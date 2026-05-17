import Stripe from "../config/stripe.js";
import CartProductModel from "../models/cartproduct_model.js";
import OrderModel from "../models/order_model.js";
import ProductModel from "../models/product_model.js";
import UserModel from "../models/user_model.js";
import mongoose from "mongoose";

const getEstimatedDeliveryTime = ()=>{
    const estimatedDeliveryTime = new Date()
    estimatedDeliveryTime.setMinutes(estimatedDeliveryTime.getMinutes() + 45)
    return estimatedDeliveryTime
}

const validateOrderPayload = async({ list_items, addressId })=>{
    if(!addressId){
        throw new Error("Please select a delivery address")
    }

    if(!Array.isArray(list_items) || !list_items.length){
        throw new Error("Your grocery cart is empty")
    }

    const productIds = list_items.map(item => item?.productId?._id || item?.productId).filter(Boolean)
    const products = await ProductModel.find({ _id : { $in : productIds }, publish : true })
    const productMap = new Map(products.map(product => [product._id.toString(),product]))

    return list_items.map(item =>{
        const productId = item?.productId?._id || item?.productId
        const product = productMap.get(productId?.toString())
        const quantity = Number(item.quantity || 1)

        if(!product){
            throw new Error("One of the grocery items is no longer available")
        }

        if(quantity < 1){
            throw new Error(`Invalid quantity for ${product.name}`)
        }

        if(product.stock !== null && product.stock < quantity){
            throw new Error(`${product.name} has only ${product.stock} item(s) left in stock`)
        }

        return {
            product,
            quantity
        }
    })
}

const reduceStockForOrderItems = async(orderItems)=>{
    for(const item of orderItems){
        if(item.stock === null || item.stock === undefined){
            continue
        }

        const updateStock = await ProductModel.updateOne({
            _id : item.productId,
            stock : { $gte : item.quantity }
        },{
            $inc : {
                stock : item.quantity * -1
            }
        })

        if(updateStock.modifiedCount === 0){
            throw new Error(`${item.name} is no longer available in the requested quantity`)
        }
    }
}

 export async function CashOnDeliveryOrderController(request,response){
    try {
        const userId = request.userId // auth middleware 
        const { list_items, totalAmt, addressId,subTotalAmt } = request.body 
        const validatedItems = await validateOrderPayload({ list_items, addressId })

        const payload = validatedItems.map(el => {
            const itemTotal = pricewithDiscount(el.product.price,el.product.discount) * el.quantity
            return({
                userId : userId,
                orderId : `ORD-${new mongoose.Types.ObjectId()}`,
                productId : el.product._id, 
                product_details : {
                    name : el.product.name,
                    image : el.product.image
                } ,
                paymentId : "",
                payment_status : "CASH ON DELIVERY",
                order_status : "PLACED",
                estimated_delivery_time : getEstimatedDeliveryTime(),
                delivery_address : addressId ,
                subTotalAmt  : itemTotal,
                totalAmt  :  itemTotal,
            })
        })

        await reduceStockForOrderItems(payload.map(item => ({
            productId : item.productId,
            quantity : validatedItems.find(el => el.product._id.toString() === item.productId.toString())?.quantity || 1,
            stock : validatedItems.find(el => el.product._id.toString() === item.productId.toString())?.product.stock,
            name : item.product_details.name
        })))
        const generatedOrder = await OrderModel.insertMany(payload)

        ///remove from the cart
        const removeCartItems = await CartProductModel.deleteMany({ userId : userId })
        const updateInUser = await UserModel.updateOne({ _id : userId }, { shopping_cart : []})

        return response.json({
            message : "Your grocery order has been placed successfully",
            error : false,
            success : true,
            data : generatedOrder
        })

    } catch (error) {
        return response.status(500).json({
            message : error.message || error ,
            error : true,
            success : false
        })
    }
}

export const pricewithDiscount = (price,dis = 1)=>{
    const discountAmout = Math.ceil((Number(price) * Number(dis)) / 100)
    const actualPrice = Number(price) - Number(discountAmout)
    return actualPrice
}

export async function paymentController(request,response){
    try {
        const userId = request.userId // auth middleware 
        const { list_items, totalAmt, addressId,subTotalAmt } = request.body 
        const validatedItems = await validateOrderPayload({ list_items, addressId })

        const user = await UserModel.findById(userId)

        const line_items  = validatedItems.map(item =>{
            return{
               price_data : {
                    currency : 'inr',
                    product_data : {
                        name : item.product.name,
                        images : item.product.image,
                        metadata : {
                            productId : item.product._id.toString()
                        }
                    },
                    unit_amount : pricewithDiscount(item.product.price,item.product.discount) * 100   
               },
               adjustable_quantity : {
                    enabled : false,
                    minimum : 1
               },
               quantity : item.quantity 
            }
        })

        const params = {
            submit_type : 'pay',
            mode : 'payment',
            payment_method_types : ['card'],
            customer_email : user.email,
            metadata : {
                userId : userId,
                addressId : addressId
            },
            line_items : line_items,
            success_url : `${process.env.FRONTEND_URL}/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url : `${process.env.FRONTEND_URL}/cancel`
        }

        const session = await Stripe.checkout.sessions.create(params)

        return response.status(200).json(session)

    } catch (error) {
        return response.status(500).json({
            message : error.message || error,
            error : true,
            success : false
        })
    }
}


const getOrderProductItems = async({
    lineItems,
    userId,
    addressId,
    paymentId,
    payment_status,
 })=>{
    const productList = []

    if(lineItems?.data?.length){
        for(const item of lineItems.data){
            const stripeProduct = await Stripe.products.retrieve(item.price.product)
            const product = await ProductModel.findById(stripeProduct.metadata.productId)

            const paylod = {
                userId : userId,
                orderId : `ORD-${new mongoose.Types.ObjectId()}`,
                productId : product?._id || stripeProduct.metadata.productId, 
                product_details : {
                    name : product?.name || stripeProduct.name,
                    image : product?.image?.length ? product.image : stripeProduct.images
                } ,
                paymentId : paymentId,
                payment_status : payment_status,
                order_status : "PLACED",
                estimated_delivery_time : getEstimatedDeliveryTime(),
                delivery_address : addressId,
                subTotalAmt  : Number(item.amount_total / 100),
                totalAmt  :  Number(item.amount_total / 100),
                quantity : item.quantity,
                stock : product?.stock,
                name : product?.name || stripeProduct.name,
            }

            productList.push(paylod)
        }
    }

    return productList
}

const createPaidStripeOrder = async(session)=>{
    if(session.payment_status !== 'paid'){
        return null
    }

    const existingOrder = await OrderModel.find({ paymentId : session.payment_intent })
    if(existingOrder.length){
        return existingOrder
    }

    const lineItems = await Stripe.checkout.sessions.listLineItems(session.id,{ limit : 100 })
    const userId = session.metadata.userId
    const orderProduct = await getOrderProductItems(
        {
            lineItems : lineItems,
            userId : userId,
            addressId : session.metadata.addressId,
            paymentId  : session.payment_intent,
            payment_status : session.payment_status,
        })

    await reduceStockForOrderItems(orderProduct)

    const order = await OrderModel.insertMany(orderProduct.map(({ quantity, stock, name, ...orderItem }) => orderItem))

    if(Boolean(order[0])){
        const removeCartItems = await  UserModel.findByIdAndUpdate(userId,{
            shopping_cart : []
        })
        const removeCartProductDB = await CartProductModel.deleteMany({ userId : userId})
    }

    return order
}

export async function confirmStripePaymentController(request,response){
    try {
        const userId = request.userId
        const { session_id } = request.body

        if(!session_id){
            return response.status(400).json({
                message : "Stripe checkout session is missing",
                error : true,
                success : false
            })
        }

        const session = await Stripe.checkout.sessions.retrieve(session_id)

        if(session.metadata.userId !== userId){
            return response.status(403).json({
                message : "This payment session does not belong to the logged-in customer",
                error : true,
                success : false
            })
        }

        const order = await createPaidStripeOrder(session)

        if(!order){
            return response.status(400).json({
                message : "Payment is not completed yet",
                error : true,
                success : false
            })
        }

        return response.json({
            message : "Payment confirmed. Your grocery order is being prepared",
            data : order,
            error : false,
            success : true
        })
    } catch (error) {
        return response.status(500).json({
            message : error.message || error,
            error : true,
            success : false
        })
    }
}

//http://localhost:8080/api/order/webhook
export async function webhookStripe(request,response){
    const signature = request.headers['stripe-signature']
    const endPointSecret = process.env.STRIPE_ENDPOINT_WEBHOOK_SECRET_KEY || process.env.STRIPE_ENPOINT_WEBHOOK_SECRET_KEY
    let event

    if(!endPointSecret){
        return response.status(500).json({
            message : "Stripe webhook secret is not configured",
            error : true,
            success : false
        })
    }

    try {
        event = Stripe.webhooks.constructEvent(request.body,signature,endPointSecret)
    } catch (error) {
        return response.status(400).json({
            message : `Webhook signature verification failed: ${error.message}`,
            error : true,
            success : false
        })
    }

    // Handle the event
  switch (event.type) {
    case 'checkout.session.completed':
      await createPaidStripeOrder(event.data.object)
      break;
    default:
      console.log(`Unhandled event type ${event.type}`);
  }

  // Return a response to acknowledge receipt of the event
  response.json({received: true});
}


export async function getOrderDetailsController(request,response){
    try {
        const userId = request.userId // order id

        const orderlist = await OrderModel.find({ userId : userId }).sort({ createdAt : -1 }).populate('delivery_address')

        return response.json({
            message : "order list",
            data : orderlist,
            error : false,
            success : true
        })
    } catch (error) {
        return response.status(500).json({
            message : error.message || error,
            error : true,
            success : false
        })
    }
}

export async function updateOrderStatusController(request,response){
    try {
        const { orderId, order_status } = request.body
        const allowedStatus = ["PLACED","CONFIRMED","PACKING","OUT_FOR_DELIVERY","DELIVERED","CANCELLED"]

        if(!orderId || !allowedStatus.includes(order_status)){
            return response.status(400).json({
                message : "Provide a valid orderId and order_status",
                error : true,
                success : false
            })
        }

        const updateOrder = await OrderModel.updateMany({
            orderId : orderId
        },{
            order_status : order_status
        })

        return response.json({
            message : "Order status updated",
            data : updateOrder,
            error : false,
            success : true
        })
    } catch (error) {
        return response.status(500).json({
            message : error.message || error,
            error : true,
            success : false
        })
    }
}
