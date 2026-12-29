import SignupForm from "../_components/SignupForm";

import { productReturn } from "@/lib/productReturn";

export default async function SignupPage({searchParams}: {searchParams: Promise<{returnTo?: string | string[]}>}) {
  return <SignupForm destination={productReturn((await searchParams).returnTo)} />;
}

