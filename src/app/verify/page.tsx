import type { Metadata } from "next";
import { Suspense } from "react";
import { Verify } from "@/components/verify";

export const metadata: Metadata = { title: "Check an attempt | Break the Yeti" };

export default function Page() {
  return <Suspense><Verify /></Suspense>;
}
