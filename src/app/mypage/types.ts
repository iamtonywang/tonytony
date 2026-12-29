export type MyPageSummary = {
	loginId: string | null;
	realName: string | null;
	phone: string | null;
	contactEmail: string | null;
	zipcode: string | null;
	address1: string | null;
	address2: string | null;
	revision: string | null;
};

export type MyPageTab = "profile" | "orders" | "refunds" | "inquiries";
