import { getApiUrl } from "@/config/api";

export async function searchCustomers(query: string) {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${getApiUrl()}/customers?q=${encodeURIComponent(query)}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) throw new Error("Failed to search customers");
  return response.json();
}

export async function createOrFindCustomer(params: { name?: string; phone?: string; notes?: string }) {
  const token = localStorage.getItem('cafe_token');
  
  const response = await fetch(`${getApiUrl()}/customers/create-or-find`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(params)
  });
  
  if (!response.ok) throw new Error("Failed to create/find customer");
  return response.json();
}
