"use client";
import dynamic from "next/dynamic";

// The first version reads the address and the browser storage, so it renders only in the browser.
const App = dynamic(() => import("./main"), { ssr: false });
export function ClassicApp() {
  return <App />;
}
