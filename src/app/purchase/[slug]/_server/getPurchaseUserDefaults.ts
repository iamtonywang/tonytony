import 'server-only';

import { getMemberSession } from "@/lib/memberSession";
import { getSupabaseServerReadonlyClient } from "@/lib/supabase/server-readonly";

type Defaults = {
  buyerDefaults: {
    name: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  receiverDefaults: {
    name: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  addressDefaults: {
    zipcode: string | null;
    address1: string | null;
    address2: string | null;
  } | null;
};

type ProfileRow = {
  real_name: string | null;
  zipcode: string | null;
  address1: string | null;
  address2: string | null;
};

export async function getPurchaseUserDefaults(): Promise<Defaults> {
  const member = await getMemberSession();
  if (!member.authenticated || !member.loginId) {
    return {
      buyerDefaults: null,
      receiverDefaults: null,
      addressDefaults: null,
    };
  }

  const supabase = await getSupabaseServerReadonlyClient();

  // Load own users row (RLS should permit own row selection)
  const { data: usersRows } = await supabase
    .from("users")
    .select("id, phone, contact_email")
    .eq("id", member.userId)
    .limit(1);
  const userRow = Array.isArray(usersRows) && usersRows.length === 1 ? usersRows[0] as {
    id: number;
    phone: string | null;
    contact_email: string | null;
  } : null;

  // Load profile by users.id when present
  let profile: ProfileRow | null = null;
  if (userRow && typeof userRow.id === "number") {
    const { data: profileRows, error: profileError } = await supabase
      .from("user_profiles")
      .select("real_name, zipcode, address1, address2")
      .eq("user_id", userRow.id)
      .limit(1);
    if (profileError) throw Error("profile_unavailable");
    profile = Array.isArray(profileRows) && profileRows.length === 1 ? (profileRows[0] as ProfileRow) : null;
  }

  const realName = profile?.real_name ?? null;
  const phone = (userRow?.phone ?? null);
  // users.email is an internal auth identifier, never a delivery contact.
  const email = userRow?.contact_email ?? null;

  return {
    buyerDefaults: {
      name: realName,
      phone,
      email,
    },
    receiverDefaults: {
      name: realName,
      phone,
      email,
    },
    addressDefaults: {
      zipcode: profile?.zipcode ?? null,
      address1: profile?.address1 ?? null,
      address2: profile?.address2 ?? null,
    },
  };
}

