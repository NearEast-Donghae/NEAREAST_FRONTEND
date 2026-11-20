import Image from "next/image";

export default function Logo() {
  return (
    <Image
      src="/neareast-logo.svg"
      alt="NEAREAST"
      width={300}
      height={65}
      unoptimized
    />
  );
}
