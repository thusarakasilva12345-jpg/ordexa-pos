import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Printer, Download, Coffee, AlertCircle, Clock, Eye } from 'lucide-react';
import { format } from 'date-fns';

interface ReceiptItem {
  item_name: string;
  quantity: number;
  unit_price: number;
  total: number;
}

interface ReceiptData {
  cafeName: string;
  billNumber: string;
  date: string;
  items: ReceiptItem[];
  total: number;
}

const PublicReceipt = () => {
  const [searchParams] = useSearchParams();
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const code = searchParams.get('code');
  const token = searchParams.get('t');

  useEffect(() => {
    const fetchReceipt = async () => {
      if (!code || !token) {
        setError('Invalid receipt link');
        setLoading(false);
        return;
      }

      try {
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
        const response = await fetch(`${apiUrl}/public/receipt?code=${code}&t=${token}`);

        if (!response.ok) {
          const errorData = await response.json();

          if (response.status === 404) {
            setError('Receipt not found');
          } else if (response.status === 410) {
            setError(errorData.error || 'This receipt link has expired');
          } else if (response.status === 429) {
            setError('Too many requests. Please try again later.');
          } else {
            setError('Failed to load receipt');
          }
          setLoading(false);
          return;
        }

        const data = await response.json();

        if (data.success) {
          setReceipt(data.data);
        } else {
          setError(data.error || 'Failed to load receipt');
        }
      } catch (err: any) {
        console.error('Error fetching receipt:', err);
        setError('Network error. Please check your connection.');
      } finally {
        setLoading(false);
      }
    };

    fetchReceipt();
  }, [code, token]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = () => {
    // Simple print to PDF (browser native)
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-cafe-50 to-cafe-100 flex items-center justify-center p-4">
        <Card className="w-full max-w-md p-8 text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cafe-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading receipt...</p>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 to-red-100 flex items-center justify-center p-4">
        <Card className="w-full max-w-md p-8 text-center">
          <AlertCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Oops!</h2>
          <p className="text-gray-600 mb-6">{error}</p>
          {error.includes('expired') && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-left">
              <div className="flex items-start gap-3">
                <Clock className="h-5 w-5 text-yellow-600 mt-0.5" />
                <div className="text-sm text-gray-700">
                  <p className="font-medium mb-1">Receipt links expire after 30 days for security.</p>
                  <p>Please contact the café if you need a copy.</p>
                </div>
              </div>
            </div>
          )}
          {error.includes('maximum views') && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-left">
              <div className="flex items-start gap-3">
                <Eye className="h-5 w-5 text-yellow-600 mt-0.5" />
                <div className="text-sm text-gray-700">
                  <p className="font-medium mb-1">This receipt has been viewed too many times.</p>
                  <p>Please contact the café if you need a new link.</p>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    );
  }

  if (!receipt) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-cafe-50 to-cafe-100 flex items-center justify-center p-4 print:bg-white print:p-0">
      <div className="w-full max-w-2xl">
        {/* Print/Download buttons - hidden when printing */}
        <div className="mb-4 flex gap-2 justify-end print:hidden">
          <Button
            onClick={handlePrint}
            variant="outline"
            className="flex items-center gap-2"
          >
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <Button
            onClick={handleDownloadPDF}
            variant="outline"
            className="flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        </div>

        {/* Receipt Card */}
        <Card className="p-8 bg-white shadow-xl print:shadow-none">
          {/* Header */}
          <div className="text-center mb-8 border-b-2 border-cafe-200 pb-6">
            <div className="flex items-center justify-center mb-3">
              <Coffee className="h-8 w-8 text-cafe-600 mr-2" />
              <h1 className="text-3xl font-bold text-cafe-800">
                {receipt.cafeName}
              </h1>
            </div>
            <p className="text-sm text-gray-500">Thank you for your visit!</p>
          </div>

          {/* Receipt Details */}
          <div className="mb-6 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Bill Number:</span>
              <span className="font-semibold text-gray-900">{receipt.billNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Date:</span>
              <span className="font-semibold text-gray-900">
                {format(new Date(receipt.date), 'PPp')}
              </span>
            </div>
          </div>

          {/* Items */}
          <div className="mb-6">
            <h3 className="text-lg font-semibold mb-4 text-gray-800 border-b pb-2">
              Items
            </h3>
            <div className="space-y-3">
              {receipt.items.map((item, index) => (
                <div
                  key={index}
                  className="flex justify-between items-start text-sm"
                >
                  <div className="flex-1">
                    <p className="font-medium text-gray-900">{item.item_name}</p>
                    <p className="text-xs text-gray-500">
                      {parseFloat(item.quantity)} × Rs. {parseFloat(item.unit_price).toFixed(2)}
                    </p>
                  </div>
                  <div className="font-semibold text-gray-900 ml-4">
                    Rs. {parseFloat(item.total).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Total */}
          <div className="border-t-2 border-cafe-200 pt-4">
            <div className="flex justify-between items-center">
              <span className="text-xl font-bold text-gray-800">TOTAL</span>
              <span className="text-2xl font-bold text-cafe-600">
                Rs. {parseFloat(receipt.total).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-8 text-center text-sm text-gray-500 border-t pt-6">
            <p className="mb-2">🙏 Thank you for visiting ORDEXIA!</p>
            <p className="text-xs">This is a digital receipt. No signature required.</p>
          </div>
        </Card>

        {/* Security Notice - hidden when printing */}
        <div className="mt-4 text-center text-xs text-gray-500 print:hidden">
          <p>🔒 This receipt link is secure and will expire in 30 days.</p>
          <p>Please save or print this receipt for your records.</p>
        </div>
      </div>
    </div>
  );
};

export default PublicReceipt;
