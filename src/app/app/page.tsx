import type { Metadata } from "next";
import { VaultApp } from "@/components/app/vault-app";

export const metadata: Metadata = {
  title: "Your vault | Yeti Leash",
  description: "Make a vault, set the limits and connect your AI. Stop it any time.",
};

export default function Page() {
  return <VaultApp />;
}
