import { Router } from 'express'
import auth from '../middleware/auth.js'
import { admin } from '../middleware/Admin.js'
import { CashOnDeliveryOrderController, confirmStripePaymentController, getOrderDetailsController, paymentController, updateOrderStatusController } from '../controllers/order_controller.js'

const orderRouter = Router()

orderRouter.post("/cash-on-delivery",auth,CashOnDeliveryOrderController)
orderRouter.post('/checkout',auth,paymentController)
orderRouter.post('/confirm-payment',auth,confirmStripePaymentController)
orderRouter.get("/order-list",auth,getOrderDetailsController)
orderRouter.put("/update-status",auth,admin,updateOrderStatusController)

export default orderRouter
