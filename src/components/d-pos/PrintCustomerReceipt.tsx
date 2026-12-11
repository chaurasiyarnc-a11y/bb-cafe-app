'use client';
import React from 'react';

export default function PrintCustomerReceipt({ 
  orderObj, currentUser, 
  storeName = 'BUM BUM CAFE', 
  storeAddress = 'मोहंद्रा', 
  storePhone = '9999999999' 
}: any) {
  if (!orderObj) return null;

  const orderDate = orderObj.timestamp?.toDate ? orderObj.timestamp.toDate() : new Date();
  const balancePts = Number(orderObj.remainingPoints ?? 0);

  return (
    <>
      <style>{`
        @media print { @page { margin: 0; } body { margin: 0; } }
        .receipt-container { line-height: 1.1; font-family: Arial, sans-serif; font-size: 11px; }
      `}</style>

      <div className="receipt-container w-[68mm] mx-auto p-1 text-black bg-white">
        
        {/* 1. Header: Name & Token on Same Line (Saves 3 lines) */}
        <div className="flex justify-between items-start border-b border-black pb-0.5 mb-0.5">
          <div className="text-left">
            <h1 className="text-[14px] font-black leading-none">{storeName}</h1>
            <p className="text-[9px] font-bold">{storeAddress} | {storePhone}</p>
          </div>
          <div className="text-right border border-black px-1">
            <p className="text-[8px] m-0 leading-none">TOKEN</p>
            <p className="text-[18px] font-black leading-none">#{orderObj.tokenNumber || '01'}</p>
          </div>
        </div>

        {/* 2. Order Info: Merged into 2 rows (Saves 3 lines) */}
        <div className="grid grid-cols-2 gap-x-2 border-b border-dotted border-black pb-0.5 mb-0.5 font-bold text-[10px]">
          <div>Inv: #{orderObj.billNumber || 5001}</div>
          <div className="text-right">{orderDate.toLocaleDateString()} {orderDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
          <div className="uppercase">Type: {orderObj.fulfillmentType || 'Counter'}</div>
          <div className="text-right uppercase">Table: {orderObj.tableNumber || 'NA'}</div>
        </div>

        {/* 3. Items List: Tightened (Saves space per item) */}
        <div className="border-b border-black mb-0.5">
          <div className="flex font-black text-[9px] uppercase border-b border-dotted border-black">
            <div className="flex-1">ITEM</div>
            <div className="w-8 text-center">QTY</div>
            <div className="w-12 text-right">AMT</div>
          </div>
          {orderObj.items?.map((item: any, idx: number) => (
            <div key={idx} className="flex font-bold py-0.5 leading-tight">
              <div className="flex-1">{item.name}</div>
              <div className="w-8 text-center">{item.quantity}</div>
              <div className="w-12 text-right">₹{item.price * item.quantity}</div>
            </div>
          ))}
        </div>

        {/* 4. Billing: Removed extra gaps (Saves 2 lines) */}
        <div className="font-bold space-y-0 text-[11px]">
          <div className="flex justify-between">
            <span>SUBTOTAL:</span>
            <span>₹{orderObj.subtotal || orderObj.total}</span>
          </div>
          {/* Extras and Discounts (Only shows if they exist) */}
          {(Number(orderObj.gstAmount) > 0 || Number(orderObj.discountAmount) > 0) && (
             <div className="flex justify-between text-[10px] italic">
               <span>Tax/Disc/Extra:</span>
               <span>₹{ (Number(orderObj.gstAmount)||0) - (Number(orderObj.discountAmount)||0) }</span>
             </div>
          )}
          <div className="flex justify-between text-[14px] font-black border-t border-black mt-0.5 pt-0.5">
            <span>GRAND TOTAL:</span>
            <span>₹{orderObj.total}</span>
          </div>
          <p className="text-[10px] text-right font-black uppercase">Mode: {orderObj.paymentMethod || 'CASH'}</p>
        </div>

        {/* 5. Loyalty & QR: Integrated and Shrunk */}
        <div className="flex items-center justify-between mt-1 pt-0.5 border-t border-dotted border-black">
           {orderObj.offlineQrUrl ? (
             <div className="flex items-center gap-1">
               <img src={orderObj.offlineQrUrl} className="w-16 h-16 border border-black" alt="QR" />
               <div className="text-[8px] font-bold leading-tight">SCAN<br/>TO<br/>PAY</div>
             </div>
           ) : <div className="text-[9px] font-bold italic">Thank You!</div>}

           <div className="text-right">
             {balancePts > 0 && <p className="text-[9px] font-black border-b border-black">Pts: {balancePts}</p>}
             <p className="text-[10px] font-black mt-1">BUM BUM CAFE</p>
             <p className="text-[8px]">bb-cafe-app.vercel.app</p>
           </div>
        </div>

      </div>
    </>
  );
}
