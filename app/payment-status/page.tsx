"use client";
import Brands from "@/components/common/Brands";
import { useCart } from "@/context/CartContext";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
applyGoogleTranslateFix();

export default function PaymentStatusPage() {
  const searchParams = useSearchParams();
  const cart = useCart();
  const status = searchParams.get("redirect_status") || "";

  useEffect(() => {
    cart?.clear?.();
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 h-full">
      <div className="flex flex-col w-full justify-center items-center grow h-[calc(100%-155px)]">
        {status === "succeeded" ? (
          <div className="flex flex-row items-center gap-3">
            <svg
              viewBox="0,0,256,256"
              width="50px"
              height="50px"
              fillRule="nonzero"
            >
              <g
                fill="#05df72"
                fillRule="nonzero"
                strokeWidth="1"
                strokeLinecap="butt"
                strokeLinejoin="miter"
                strokeMiterlimit="10"
              >
                <g transform="scale(5.12,5.12)">
                  <path d="M25,2c-12.69047,0 -23,10.30953 -23,23c0,12.69047 10.30953,23 23,23c12.69047,0 23,-10.30953 23,-23c0,-12.69047 -10.30953,-23 -23,-23zM25,4c11.60953,0 21,9.39047 21,21c0,11.60953 -9.39047,21 -21,21c-11.60953,0 -21,-9.39047 -21,-21c0,-11.60953 9.39047,-21 21,-21zM34.98828,14.98828c-0.3299,0.0065 -0.63536,0.17531 -0.81641,0.45117l-10.20117,15.03711l-7.29102,-6.76562c-0.26069,-0.25084 -0.63652,-0.34135 -0.98281,-0.23667c-0.3463,0.10468 -0.60907,0.38821 -0.68715,0.74145c-0.07809,0.35324 0.04068,0.72112 0.31059,0.96201l8.99609,8.34766l11.51172,-16.96484c0.2153,-0.3085 0.23926,-0.71173 0.06201,-1.04356c-0.17725,-0.33183 -0.52573,-0.53612 -0.90186,-0.5287z"></path>
                </g>
              </g>
            </svg>
            <span>Paiement réussi.</span>
          </div>
        ) : (
          <div className="flex flex-row items-center gap-3">
            <svg
              viewBox="0,0,256,256"
              width="50px"
              height="50px"
              fillRule="nonzero"
            >
              <g
                fill="#ff6467"
                fillRule="nonzero"
                strokeWidth="1"
                strokeLinecap="butt"
                strokeLinejoin="miter"
                strokeMiterlimit="10"
              >
                <g transform="scale(5.12,5.12)">
                  <path d="M25,2c-12.69047,0 -23,10.30953 -23,23c0,12.69047 10.30953,23 23,23c12.69047,0 23,-10.30953 23,-23c0,-12.69047 -10.30953,-23 -23,-23zM25,4c11.60953,0 21,9.39047 21,21c0,11.60953 -9.39047,21 -21,21c-11.60953,0 -21,-9.39047 -21,-21c0,-11.60953 9.39047,-21 21,-21zM32.99023,15.98633c-0.26377,0.00624 -0.51439,0.11645 -0.69727,0.30664l-7.29297,7.29297l-7.29297,-7.29297c-0.18827,-0.19353 -0.4468,-0.30272 -0.7168,-0.30274c-0.40692,0.00011 -0.77321,0.24676 -0.92633,0.62377c-0.15312,0.37701 -0.06255,0.80921 0.22907,1.09303l7.29297,7.29297l-7.29297,7.29297c-0.26124,0.25082 -0.36648,0.62327 -0.27512,0.97371c0.09136,0.35044 0.36503,0.62411 0.71547,0.71547c0.35044,0.09136 0.72289,-0.01388 0.97371,-0.27512l7.29297,-7.29297l7.29297,7.29297c0.25082,0.26124 0.62327,0.36648 0.97371,0.27512c0.35044,-0.09136 0.62411,-0.36503 0.71547,-0.71547c0.09136,-0.35044 -0.01388,-0.72289 -0.27512,-0.97371l-7.29297,-7.29297l7.29297,-7.29297c0.29724,-0.28583 0.38857,-0.7248 0.23,-1.10546c-0.15857,-0.38066 -0.53454,-0.62497 -0.94679,-0.61524z"></path>
                </g>
              </g>
            </svg>
            <span>Échec du paiement.</span>
          </div>
        )}
      </div>
      <Brands />
    </div>
  );
}
