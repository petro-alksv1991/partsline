"use client";
import { applyGoogleTranslateFix } from "@/utils/common/apply-google-translate";
import { Fragment, useState } from "react";
applyGoogleTranslateFix();

enum Tabs {
  DESCRIPTION,
  CROSS_CODE,
}

type CrossItem = { code: string; name: string };

function normalizeCrossCodes(crossCode: string): CrossItem[] {
  if (!crossCode) return [];

  const crossCodeSplitByComma = crossCode.split(",");

  if (!crossCodeSplitByComma?.length) return [];

  return crossCodeSplitByComma.map((item) => {
    const itemSplit = item.split(":");
    return {
      name: itemSplit[0]?.trim(),
      code: itemSplit[1]?.trim(),
    };
  });
}

export default function ProductTabs({ description = "", crossCode }) {
  const [state, setState] = useState(Tabs.DESCRIPTION);
  const crossCodeList = normalizeCrossCodes(crossCode);

  return (
    <div>
      <div className="flex justify-center gap-3 border-b border-gray-200">
        <button
          className={`p-3 text-lg font-semibold ${
            state === Tabs.DESCRIPTION
              ? "border-b-4 border-gray-300"
              : "border-b-4 border-white"
          }`}
          onClick={() => setState(Tabs.DESCRIPTION)}
        >
          Description
        </button>
        <button
          className={`p-3 text-lg font-semibold ${
            state === Tabs.CROSS_CODE
              ? "border-b-4 border-gray-300"
              : "border-b-4 border-white"
          }`}
          onClick={() => setState(Tabs.CROSS_CODE)}
        >
          Cross codes
        </button>
      </div>
      <div className="min-h-10 pt-3 px-3">
        {state === Tabs.DESCRIPTION && (
          <div dangerouslySetInnerHTML={{ __html: description }}></div>
        )}
        {state === Tabs.CROSS_CODE && (
          <>
            {crossCodeList?.length ? (
              <div className="grid grid-cols-[40%_60%] gap-2">
                {crossCodeList.map((item, index) => (
                  <Fragment key={index}>
                    <div>{item.name}</div>
                    <div>{item.code}</div>
                  </Fragment>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
