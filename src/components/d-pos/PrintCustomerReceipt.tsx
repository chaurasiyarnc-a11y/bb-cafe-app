'use client';
import React from 'react';

interface PrintReceiptProps {
  orderObj: any;
  currentUser?: any;
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
}

export default function PrintCustomerReceipt({ 
  orderObj, 
  currentUser, 
  storeName = 'BUM BUM CAFE', 
  storeAddress = 'न्यू बस स्टैंड मोहंद्रा', 
  storePhone = '9999999999' 
}: PrintReceiptProps) {
  if (!orderObj) return null;

  const orderDate = orderObj.timestamp?.toDate 
    ? orderObj.timestamp.toDate() 
    : new Date(orderObj.timestamp || Date.now());

  let upiId = (orderObj.upiId || 'Q991347275@ybl').trim();
  if (!upiId.includes('@') && upiId.toLowerCase().includes('ybl')) {
    upiId = upiId.replace(/ybl/i, '@ybl');
  }

  const earnedPts = Number(orderObj.pointsEarned ?? Math.floor((orderObj.total || 0) / 100));
  const redeemedPts = Number(orderObj.pointsRedeemed || 0);
  const balancePts = Number(orderObj.remainingPoints ?? orderObj.customerPoints ?? 0);
  const pointsDiscountAmt = Number(orderObj.pointsDiscount || (redeemedPts > 0 ? redeemedPts : 0));

  return (
    <>
      <style>{`
        @media print {
          @page { margin: 0; }
          body { margin: 0; padding: 0; }
          .prevent-cut { page-break-inside: avoid; }
        }
      `}</style>

      <div 
        style={{ fontFamily: 'Arial, sans-serif', color: '#000' }}
        className="w-[68mm] max-w-[68mm] mx-auto bg-white p-1 text-[11px] leading-tight select-none"
      >
        
        {/* कॉम्पैक्ट हेडर और टोकन */}
        <div className="text-center border-b border-black pb-1 mb-1 prevent-cut">
          <div className="flex justify-between items-center mb-1">
             <span className="text-[14px] font-black">{storeName}</span>
             <span className="border border-black px-1 font-black text-[14px]">#{orderObj.tokenNumber || '01'}</span>
          </div>
          <p className="text-[10px] font-bold">{storeAddress}</p>
          <p className="font-bold">Mob: {storePhone}</p>
        </div>

        {/* ऑर्डर डिटेल्स (Compact) */}
        <div className="border-b border-black pb-1 mb-1 font-bold prevent-cut">
          <div className="flex justify-between">
            <span>Inv: #{orderObj.billNumber || 5001}</span>
            <span>{orderDate.toLocaleDateString()}</span>
          </div>
          <div className="flex justify-between">
            <span>Type: {orderObj.fulfillmentType || 'Counter'}</span>
            <span>{orderDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          {orderObj.tableNumber && <div className="text-center font-black">TABLE: {orderObj.tableNumber}</div>}
        </div>

        {/* आइटम लिस्ट (Tighter Layout) */}
        <div className="border-b border-black mb-1">
          <div className="flex font-black border-b border-dotted border-black pb-0.5 mb-1 uppercase text-[10px]">
            <div className="flex-1 text-left">ITEM</div>
            <div className="w-[25px] text-center">QTY</div>
            <div className="w-[45px] text-right">AMT</div>
          </div>
          {orderObj.items?.map((item: any, idx: number) => (
            <div key={idx} className="mb-1 prevent-cut">
              <div className="flex font-bold">
                <div className="flex-1 text-left leading-none">{item.name}</div>
                <div className="w-[25px] text-center">{item.quantity}</div>
                <div className="w-[45px] text-right">₹{item.price * item.quantity}</div>
              </div>
              {item.quantity > 1 && <div className="text-[9px] font-semibold italic">(@ ₹{item.price})</div>}
            </div>
          ))}
        </div>

        {/* बिल टोटल्स (No Spacing) */}
        <div className="border-b border-black pb-1 mb-1 font-bold space-y-0.5 prevent-cut">
          {Number(orderObj.gstAmount) > 0 && (
            <div className="flex justify-between"><span>GST ({orderObj.gstRate}%):</span><span>+₹{orderObj.gstAmount}</span></div>
          )}
          {(Number(orderObj.packingCharge) > 0 || Number(orderObj.deliveryFee) > 0) && (
            <div className="flex justify-between"><span>Extra (Pack/Del):</span><span>+₹{(Number(orderObj.packingCharge) || 0) + (Number(orderObj.deliveryFee) || 0)}</span></div>
          )}
          {(Number(orderObj.discountAmount) > 0 || pointsDiscountAmt > 0) && (
            <div className="flex justify-between"><span>Discount:</span><span>-₹{(Number(orderObj.discountAmount) || 0) + pointsDiscountAmt}</span></div>
          )}
          <div className="flex justify-between text-[13px] font-black pt-0.5 border-t border-dotted border-black">
            <span>TOTAL:</span>
            <span>₹{orderObj.total}</span>
          </div>
          <div className="text-[10px] text-right italic font-black uppercase">Mode: {orderObj.paymentMethod || 'CASH'}</div>
        </div>

        {/* कॉम्पैक्ट लॉयल्टी (केवल 1 लाइन में) */}
        {balancePts > 0 && (
          <div className="text-center text-[10px] font-bold border-b border-black pb-1 mb-1 prevent-cut">
             ⭐ Points Balance: {balancePts} Pts ⭐
          </div>
        )}

        {/* QR कोड (Smaller size) */}
        {orderObj.offlineQrUrl && (
          <div className="text-center mb-1 prevent-cut flex flex-col items-center">
            <p className="text-[10px] font-bold mb-1 uppercase">Scan to Pay ₹{orderObj.total}</p>
            <img src={orderObj.offlineQrUrl} alt="QR" className="w-24 h-24 border border-black p-0.5" />
            <p className="text-[9px] mt-0.5 font-mono">UPI: {upiId}</p>
          </div>
        )}

        {/* कॉम्पैक्ट फुटर */}
        <div className="text-center prevent-cut leading-none">
          <p className="text-[11px] font-black">Thank You, Visit Again!</p>
          <p className="text-[9px] mt-1 italic">bb-cafe-app.vercel.app</p>
        </div>
      </div>
    </>
  );
}
