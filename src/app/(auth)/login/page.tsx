import LoginForm from "../_components/LoginForm";

import { productReturn } from "@/lib/productReturn";

export default async function LoginPage({searchParams}: {searchParams: Promise<{returnTo?: string | string[]}>}) {
  return <LoginForm destination={productReturn((await searchParams).returnTo)} />;
}

