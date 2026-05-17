import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
dotenv.config()
import cookieParser from 'cookie-parser'
import morgan from 'morgan'
import helmet from 'helmet'
import connectDB from './config/connectDB.js'
import userRouter from './route/user_route.js'
import categoryRouter from './route/category_route.js'
import uploadRouter from './route/upload_router.js'
import subCategoryRouter from './route/subCategory_route.js'
import productRouter from './route/product_route.js'
import cartRouter from './route/cart_route.js'
import addressRouter from './route/address_route.js'
import orderRouter from './route/order_route.js'
import { webhookStripe } from './controllers/order_controller.js'

import dns from 'dns'
dns.setServers(['8.8.8.8', '8.8.4.4']);

const app = express()
const allowedOrigins = process.env.FRONTEND_URL?.split(',').map(origin => origin.trim()).filter(Boolean) || []

app.use(cors({
    credentials : true,
    origin : function(origin,callback){
        if(!origin || allowedOrigins.includes(origin)){
            return callback(null,true)
        }

        return callback(new Error("Not allowed by CORS"))
    }
}))
app.post('/api/order/webhook',express.raw({ type : 'application/json' }),webhookStripe)
app.use(express.json())
app.use(cookieParser())
app.use(morgan("dev"))
app.use(helmet({
    crossOriginResourcePolicy : false
}))

const PORT = process.env.PORT || 8080

app.get("/",(request,response)=>{
    ///server to client
    response.json({
        message : "Server is running " + PORT
    })
})

app.get("/health",(request,response)=>{
    response.json({
        status : "ok",
        service : "grocerysite1-backend"
    })
})

app.use('/api/user',userRouter)
app.use("/api/category",categoryRouter)
app.use("/api/file",uploadRouter)
app.use("/api/subcategory",subCategoryRouter)
app.use("/api/product",productRouter)
app.use("/api/cart",cartRouter)
app.use("/api/address",addressRouter)
app.use('/api/order',orderRouter)


connectDB().then(()=>{
    app.listen(PORT,()=>{
        console.log("Server is running",PORT)
    })
})
