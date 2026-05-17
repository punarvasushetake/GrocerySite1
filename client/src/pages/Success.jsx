import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Axios from '../utils/Axios'
import SummaryApi from '../common/SummaryApi'
import AxiosToastError from '../utils/AxiosToastError'
import { useGlobalContext } from '../provider/GlobalProvider'

const Success = () => {
  const location = useLocation()
  const { fetchCartItem, fetchOrder } = useGlobalContext()
  const [successText, setSuccessText] = useState(location?.state?.text ? `${location.state.text} placed successfully` : "Payment received. Confirming your grocery order...")
  const fetchCartItemRef = useRef(fetchCartItem)
  const fetchOrderRef = useRef(fetchOrder)

  fetchCartItemRef.current = fetchCartItem
  fetchOrderRef.current = fetchOrder

  useEffect(()=>{
    const confirmPayment = async()=>{
      const params = new URLSearchParams(location.search)
      const sessionId = params.get('session_id')

      if(!sessionId){
        return
      }

      try {
        const response = await Axios({
          ...SummaryApi.confirm_payment,
          data : {
            session_id : sessionId
          }
        })

        const { data : responseData } = response

        if(responseData.success){
          setSuccessText(responseData.message)
          fetchCartItemRef.current()
          fetchOrderRef.current()
        }
      } catch (error) {
        setSuccessText("Payment received. We are still syncing your grocery order")
        AxiosToastError(error)
      }
    }

    confirmPayment()
  },[location.search])
    
  return (
    <div className='m-2 w-full max-w-md bg-green-200 p-4 py-5 rounded mx-auto flex flex-col justify-center items-center gap-5'>
        <p className='text-green-800 font-bold text-lg text-center'>{successText}</p>
        <Link to="/" className="border border-green-900 text-green-900 hover:bg-green-900 hover:text-white transition-all px-4 py-1">Continue Shopping</Link>
    </div>
  )
}

export default Success
