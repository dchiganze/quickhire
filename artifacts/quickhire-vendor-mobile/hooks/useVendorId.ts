import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export function useVendorId(): number {
  const [vendorId, setVendorId] = useState(1);

  useEffect(() => {
    AsyncStorage.getItem("qh_vendor_id").then((storedId) => {
      const parsedId = Number(storedId);
      if (Number.isInteger(parsedId) && parsedId > 0) setVendorId(parsedId);
    }).catch(() => {});
  }, []);

  return vendorId;
}