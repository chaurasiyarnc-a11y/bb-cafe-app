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
  let upiId = (orderObj.upiId || 'Q991347275@ybl').trim();

  return (
    <>
      <style>{`
        @media print { 
          @page { margin: 0; } 
          body { margin: 0; padding: 0; } 
        }
        .receipt-container { 
          line-height: 1.1; 
          font-family: 'Arial', sans-serif; 
          color: #000;
        }
      `}</style>

      <div className="receipt-container w-[68mm] mx-auto p-1 bg-white">
        
        {/* 1. कॉम्पैक्ट हेडर + टोकन (एक ही लाइन में) */}
        <div className="flex justify-between items-center border-b-2 border-black pb-1 mb-1">
          <div className="flex-1">
            <h1 className="text-[15px] font-black leading-none uppercase">{storeName}</h1>
            <p className="text-[9px] font-bold">{storeAddress} | {storePhone}</p>
          </div>
          <div className="text-right border-2 border-black px-1 py-0.5 bg-white">
            <p className="text-[8px] font-black leading-none m-0">TOKEN</p>
            <p className="text-[22px] font-black leading-none">#{orderObj.tokenNumber || '01'}</p>
          </div>
        </div>

        {/* 2. आर्डर डिटेल्स (दो कॉलम में ताकि जगह बचे) */}
        <div className="grid grid-cols-2 text-[10px] font-bold border-b border-dotted border-black pb-1 mb-1">
          <div>Inv: #{orderObj.billNumber || 5001}</div>
          <div className="text-right">{orderDate.toLocaleDateString()} {orderDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
          <div className="uppercase">Type: {orderObj.fulfillmentType || 'Counter'}</div>
          {orderObj.tableNumber && <div className="text-right font-black uppercase">Table: {orderObj.tableNumber}</div>}
        </div>

        {/* 3. आइटम्स (टाइट स्पेसिंग) */}
        <div className="border-b border-black mb-1">
          <div className="flex font-black text-[9px] uppercase border-b border-dotted border-black pb-0.5">
            <div className="flex-1">ITEM</div>
            <div className="w-8 text-center">QTY</div>
            <div className="w-12 text-right">AMT</div>
          </div>
          {orderObj.items?.map((item: any, idx: number) => (
            <div key={idx} className="flex font-bold py-0.5 text-[11px]">
              <div className="flex-1 leading-tight">{item.name}</div>
              <div className="w-8 text-center">{item.quantity}</div>
              <div className="w-12 text-right">₹{item.price * item.quantity}</div>
            </div>
          ))}
        </div>

        {/* 4. बिल टोटल (बिना गैप के) */}
        <div className="font-bold text-[11px] space-y-0.5">
          <div className="flex justify-between">
            <span>SUBTOTAL:</span>
            <span>₹{orderObj.subtotal || orderObj.total}</span>
          </div>
          
          {/* टैक्स/डिस्काउंट एक ही लाइन में */}
          {(Number(orderObj.gstAmount) > 0 || Number(orderObj.discountAmount) > 0) && (
            <div className="flex justify-between text-[10px] italic">
              <span>Tax/Discount/Extras:</span>
              <span>₹{(Number(orderObj.gstAmount)||0) - (Number(orderObj.discountAmount)||0)}</span>
            </div>
          )}

          <div className="flex justify-between text-[16px] font-black border-t-2 border-black pt-0.5 mt-0.5">
            <span>TOTAL:</span>
            <span>₹{orderObj.total}</span>
          </div>
          <div className="flex justify-between text-[10px] font-black uppercase">
            <span>Mode: {orderObj.paymentMethod || 'CASH'}</span>
            {balancePts > 0 && <span>Pts: {balancePts}</span>}
          </div>
        </div>

        {/* 5. बड़ा QR कोड (जैसा आपको चाहिए था) */}
        {orderObj.offlineQrUrl && (
          <div className="mt-2 text-center border-t border-dotted border-black pt-2">
            <p className="text-[11px] font-black mb-1 uppercase tracking-tight">Scan to Pay ₹{orderObj.total}</p>
            <div className="inline-block border-2 border-black p-1 bg-white">
              <img src={orderObj.offlineQrUrl} alt="QR" className="w-36 h-36 block mx-auto" />
            </div>
            <p className="text-[9px] font-mono mt-1 font-bold">{upiId}</p>
          </div>
        )}

        {/* 6. छोटा फुटर */}
        <div className="text-center mt-2 border-t border-black pt-1">
          <p className="text-[11px] font-black">❤ Thank You, Visit Again ❤</p>
          <p className="text-[8px] italic opacity-80">bb-cafe-app.vercel.app</p>
        </div>
      </div>
    </>
  );
}
