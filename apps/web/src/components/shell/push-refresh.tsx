"use client";

import { useEffect } from "react";
import { savePushDevice } from "@/actions/push";
import { refreshPush } from "@/lib/push/client";

/** Keeps this device registered with FCM while push is on here. Renders nothing. */
export function PushRefresh() {
  useEffect(() => {
    refreshPush()
      .then((changed) => changed && savePushDevice(changed.fid, navigator.userAgent, changed.old))
      .catch(() => {});
  }, []);
  return null;
}
