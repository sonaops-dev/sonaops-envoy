"use client";

import { Typography } from "@arco-design/web-react";
import Image from "next/image";
import { PRODUCT_NAME } from "@/lib/product";

export function EnvoyLogo({ fullName = false }: { fullName?: boolean }) {
  return (
    <span aria-label={PRODUCT_NAME} className="envoy-logo">
      <Image
        alt=""
        aria-hidden="true"
        className="envoy-mark"
        height={30}
        src="/icon.svg"
        width={30}
      />
      <Typography.Text bold>
        {fullName ? PRODUCT_NAME : "Envoy"}
      </Typography.Text>
    </span>
  );
}
