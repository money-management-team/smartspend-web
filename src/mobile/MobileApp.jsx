import { useEffect } from "react";
import { useRoutes } from "react-router-dom";

import { PWA_BUILD, releaseHead, syncPwa } from "./pwa/worker.js";
import { mobileRoutes } from "./routes.jsx";

/*
 * The Mobile route tree. Loaded lazily by entry/MobileEntry.jsx, and only for
 * a Mobile URL, so the Desktop route table is never part of it.
 *
 * The PWA metadata and worker are set up here, for every /m page, signed in or
 * not: a first visit lands on /m/signin, and Chrome only offers to install a page
 * that links the manifest. The shell's usePwa reuses the same registration for its
 * update and offline notices. The head is released only when Mobile itself unmounts.
 */
export default function MobileApp() {
  useEffect(() => {
    syncPwa();
    return () => {
      if (PWA_BUILD) releaseHead();
    };
  }, []);
  return useRoutes(mobileRoutes);
}
