import type { Metadata } from "next";
import { WalletPage } from "@/components/wallet";

export const metadata: Metadata = { title: "Wallet", robots: { index: false } };

export default function Wallet() {
  return <WalletPage />;
}
