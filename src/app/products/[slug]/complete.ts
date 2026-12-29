import { descriptions, charges, imagePattern, type Terms } from "@/lib/catalogFields";

export function complete(t?: Terms | null) {
  return !!t && Object.keys(descriptions).every(k=>k==="source" || (typeof t[k]==="string" && t[k].trim())) &&
    imagePattern.test(String(t.image)) && Object.keys(charges).every(k=>Number.isInteger(t[k]) && Number(t[k])>=0) &&
    !!t.regions && typeof t.regions==="object" && !Array.isArray(t.regions) &&
    Object.entries(t.regions).every(([code,v])=>/^[0-9]{5}$/.test(code)&&Number.isInteger(v)&&v>=0);
}
