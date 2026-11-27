import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Zap, AlertTriangle, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { getConsumptionSummary, getTariff, getLiveSamples, getAlerts, getDevices } from "@/lib/mockApi";
import { format, startOfDay } from "date-fns";
import { Device } from "@/types/pos";

export function PowerConsumptionCard() {
  const [energyKWh, setEnergyKWh] = useState(0);
  const [costRs, setCostRs] = useState(0);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [alerts, setAlerts] = useState<number>(0);
  const [noDataDevices, setNoDataDevices] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 30000); // Poll every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      const today = format(startOfDay(new Date()), "yyyy-MM-dd'T'HH:mm:ss");
      const now = new Date().toISOString();
      
      const [summary, tariff, liveSamples, openAlerts, devices] = await Promise.all([
        getConsumptionSummary({ startISO: today, endISO: now }),
        getTariff(),
        getLiveSamples(),
        getAlerts({ status: 'Open' }),
        getDevices(),
      ]);

      setEnergyKWh(summary.total.energyKWh);
      setCostRs(summary.total.costRs);
      
      // Check for high temp alerts
      const highTempAlerts = openAlerts.filter(a => a.kind === 'HighTemp').length;
      setAlerts(highTempAlerts);

      // Check for no data (last sample > 30 min ago)
      const cutoff = new Date(Date.now() - 30 * 60 * 1000);
      const noDataCount = devices.filter(device => {
        const latestSample = liveSamples.find(s => s.deviceId === device.deviceId);
        return !latestSample || new Date(latestSample.tsISO) < cutoff;
      }).length;
      setNoDataDevices(noDataCount);

      if (liveSamples.length > 0) {
        const latestTs = liveSamples.reduce((latest, s) => {
          const ts = new Date(s.tsISO);
          return ts > latest ? ts : latest;
        }, new Date(0));
        setLastUpdate(latestTs);
      }
      
      setLoading(false);
    } catch (error) {
      console.error('Failed to load power consumption:', error);
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Zap className="w-5 h-5 text-warning" />
            Power Today
          </CardTitle>
          <Link to="/tools/consumption">
            <Button variant="ghost" size="sm">
              <ExternalLink className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="text-center text-muted-foreground py-4">Loading...</div>
        ) : (
          <>
            <div>
              <div className="text-3xl font-bold">{energyKWh.toFixed(2)} kWh</div>
              <div className="text-sm text-muted-foreground mt-1">
                ≈ {formatCurrency(costRs)} • Last update {lastUpdate ? format(lastUpdate, "HH:mm") : "—"}
              </div>
            </div>

            {(alerts > 0 || noDataDevices > 0) && (
              <div className="space-y-2">
                {alerts > 0 && (
                  <Badge variant="destructive" className="w-full justify-start">
                    <AlertTriangle className="w-3 h-3 mr-1" />
                    {alerts} High Temp Alert{alerts > 1 ? 's' : ''}
                  </Badge>
                )}
                {noDataDevices > 0 && (
                  <Badge variant="secondary" className="w-full justify-start bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200">
                    <AlertTriangle className="w-3 h-3 mr-1" />
                    {noDataDevices} Device{noDataDevices > 1 ? 's' : ''} No Data
                  </Badge>
                )}
              </div>
            )}

            <Link to="/tools/consumption">
              <Button variant="outline" size="sm" className="w-full">
                View Details
              </Button>
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  );
}
