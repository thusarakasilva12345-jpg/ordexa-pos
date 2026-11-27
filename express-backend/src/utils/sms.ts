/**
 * SMS Service - Text.lk Integration
 * 
 * This module handles SMS sending via Text.lk API
 */

interface SMSResponse {
    status: 'success' | 'error';
    message?: string;
    data?: any;
}

interface SendSMSParams {
    recipient: string;
    message: string;
    sender_id?: string;
    schedule_time?: string;
}

/**
 * SMS Service Class
 */
export class TextLKSMSService {
    private apiToken: string;
    private senderId: string;
    private apiEndpoint: string;

    constructor(apiToken: string, senderId: string = 'ON THE WAY') {
        this.apiToken = apiToken;
        this.senderId = senderId;
        this.apiEndpoint = 'https://app.text.lk/api/http/sms/send';
    }

    /**
     * Send SMS via Text.lk API
     */
    async sendSMS(params: SendSMSParams): Promise<SMSResponse> {
        const {
            recipient,
            message,
            sender_id = this.senderId,
            schedule_time
        } = params;

        try {
            const payload: any = {
                api_token: this.apiToken,
                recipient: recipient,
                sender_id: sender_id,
                type: 'plain',
                message: message
            };

            if (schedule_time) {
                payload.schedule_time = schedule_time;
            }

            console.log(`[SMS] Sending to ${recipient}...`);

            // SMS DISABLED BY USER REQUEST
            console.log(`[SMS] ⚠️ SMS functionality is disabled. Mocking success for ${recipient}`);
            return {
                status: 'success',
                message: 'SMS functionality disabled',
                data: { mock: true }
            };

            /*
            const response = await fetch(this.apiEndpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify(payload)
            });
            */

            /*
            const data = await response.json();

            if (data.status === 'success') {
                console.log(`[SMS] ✅ Sent successfully to ${recipient}`);
                return data;
            } else {
                console.error(`[SMS] ❌ Failed to send to ${recipient}:`, data.message);
                throw new Error(data.message || 'SMS send failed');
            }
            */

        } catch (error: any) {
            console.error(`[SMS] ❌ Error sending to ${recipient}:`, error.message);
            return {
                status: 'error',
                message: error.message
            };
        }
    }

    /**
     * Send receipt SMS
     */
    async sendReceiptSMS(params: {
        phone: string;
        billNumber: string;
        amount: number;
        receiptUrl: string;
        customerName?: string;
    }): Promise<SMSResponse> {
        const {
            phone,
            billNumber,
            amount,
            receiptUrl,
            customerName
        } = params;

        // Build personalized message with customer name
        let greeting = 'Dear Customer';
        if (customerName && customerName.trim()) {
            greeting = `Dear ${customerName.trim()}`;
        }

        const message = `${greeting},
ON THE WAY CAFÉ
Bill: ${billNumber}
Total: Rs. ${amount.toFixed(2)}
Receipt: ${receiptUrl}
Thank you!`;

        return this.sendSMS({
            recipient: phone,
            message: message
        });
    }

    /**
     * View SMS status by UID
     */
    async viewSMS(uid: string): Promise<SMSResponse> {
        try {
            const response = await fetch(`https://app.text.lk/api/http/sms/${uid}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    api_token: this.apiToken
                })
            });

            return await response.json();
        } catch (error: any) {
            console.error('[SMS] Error viewing SMS:', error.message);
            return {
                status: 'error',
                message: error.message
            };
        }
    }
}

// Export singleton instance
let smsService: TextLKSMSService | null = null;

export function getSMSService(): TextLKSMSService {
    if (!smsService) {
        const apiToken = process.env.TEXTLK_API_TOKEN || '';
        const senderId = process.env.TEXTLK_SENDER_ID || 'ON THE WAY';

        // Don't throw if not set, just warn and return a dummy or throw when used?
        // The original code throws. But maybe we should allow starting without it.
        // I'll keep the original behavior but maybe wrap it in try-catch in usage.
        if (!apiToken) {
            console.warn('TEXTLK_API_TOKEN environment variable not set. SMS features will fail.');
            // throw new Error('TEXTLK_API_TOKEN environment variable not set');
        }

        smsService = new TextLKSMSService(apiToken, senderId);
    }

    return smsService;
}
