import CartProductModel from "../models/cartproduct_model.js";
import ProductModel from "../models/product_model.js";
import UserModel from "../models/user_model.js";

export const addToCartItemController = async(request,response)=>{
    try {
        const  userId = request.userId
        const { productId } = request.body
        
        if(!productId){
            return response.status(402).json({
                message : "Provide productId",
                error : true,
                success : false
            })
        }

        const product = await ProductModel.findOne({ _id : productId, publish : true })
        if(!product){
            return response.status(404).json({
                message : "This grocery item is no longer available",
                error : true,
                success : false
            })
        }

        if(product.stock !== null && product.stock < 1){
            return response.status(400).json({
                message : `${product.name} is out of stock`,
                error : true,
                success : false
            })
        }

        const checkItemCart = await CartProductModel.findOne({
            userId : userId,
            productId : productId
        })

        if(checkItemCart){
            return response.status(400).json({
                message : "Item already in cart",
                error : true,
                success : false
            })
        }

        const cartItem = new CartProductModel({
            quantity : 1,
            userId : userId,
            productId : productId
        })
        const save = await cartItem.save()

        const updateCartUser = await UserModel.updateOne({ _id : userId},{
            $push : { 
                shopping_cart : productId
            }
        })

        return response.json({
            data : save,
            message : "Item added to your grocery cart",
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

export const getCartItemController = async(request,response)=>{
    try {
        const userId = request.userId

        const cartItem =  await CartProductModel.find({
            userId : userId
        }).populate('productId')

        return response.json({
            data : cartItem,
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

export const updateCartItemQtyController = async(request,response)=>{
    try {
        const userId = request.userId 
        const { _id,qty } = request.body

        if(!_id ||  !qty){
            return response.status(400).json({
                message : "provide _id, qty",
                error : true,
                success : false
            })
        }

        if(Number(qty) < 1){
            return response.status(400).json({
                message : "Quantity should be at least 1",
                error : true,
                success : false
            })
        }

        const cartItem = await CartProductModel.findOne({
            _id : _id,
            userId : userId
        }).populate('productId')

        if(!cartItem){
            return response.status(404).json({
                message : "Cart item not found",
                error : true,
                success : false
            })
        }

        if(cartItem.productId.stock !== null && cartItem.productId.stock < Number(qty)){
            return response.status(400).json({
                message : `${cartItem.productId.name} has only ${cartItem.productId.stock} item(s) left in stock`,
                error : true,
                success : false
            })
        }

        const updateCartitem = await CartProductModel.updateOne({
            _id : _id,
            userId : userId
        },{
            quantity : qty
        })

        return response.json({
            message : "Cart updated",
            success : true,
            error : false, 
            data : updateCartitem
        })

    } catch (error) {
        return response.status(500).json({
            message : error.message || error,
            error : true,
            success : false
        })
    }
}

export const deleteCartItemQtyController = async(request,response)=>{
    try {
      const userId = request.userId // middleware
      const { _id } = request.body 
      
      if(!_id){
        return response.status(400).json({
            message : "Provide _id",
            error : true,
            success : false
        })
      }

      const deleteCartItem  = await CartProductModel.deleteOne({_id : _id, userId : userId })

      return response.json({
        message : "Item removed from cart",
        error : false,
        success : true,
        data : deleteCartItem
      })

    } catch (error) {
        return response.status(500).json({
            message : error.message || error,
            error : true,
            success : false
        })
    }
}
