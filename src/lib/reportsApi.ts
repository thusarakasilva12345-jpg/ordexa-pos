import type { ReportRow, TransactionType, PaymentMethod } from "@/types/pos";
import { getApiUrl } from "@/config/api";

const API_BASE = getApiUrl();

interface FetchReportRowsParams {
  startISO: string;
  endISO: string;
  itemIds?: string[];
  types?: TransactionType[];
  paymentMethods?: PaymentMethod[];
}

export const fetchReportRows = async (params: FetchReportRowsParams): Promise<{ rows: ReportRow[] }> => {
  const token = localStorage.getItem('cafe_token');
  const queryParams = new URLSearchParams();
  
  queryParams.append('startISO', params.startISO);
  queryParams.append('endISO', params.endISO);
  
  if (params.itemIds && params.itemIds.length > 0) {
    queryParams.append('itemIds', params.itemIds.join(','));
  }
  
  if (params.types && params.types.length > 0) {
    queryParams.append('types', params.types.join(','));
  }
  
  if (params.paymentMethods && params.paymentMethods.length > 0) {
    queryParams.append('paymentMethods', params.paymentMethods.join(','));
  }
  
  const response = await fetch(`${API_BASE}/reports/rows?${queryParams.toString()}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch report rows: ${response.statusText}`);
  }
  
  return response.json();
};
