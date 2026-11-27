import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { Thermometer, Zap, TrendingUp, AlertTriangle, Settings as SettingsIcon, Download } from "lucide-react";
import { format, startOfDay, subDays, startOfMonth } from "date-fns";
import {
  getDevices,
  getLiveSamples,
  getSampleSeries,
  getConsumptionSummary,
  getTariff,
  setTariff,
  updateDevice,
  getAlerts,
} from "@/lib/mockApi";
import { Device, Sample, Summary, Tariff } from "@/types/pos";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

const Consumption = () => {
  const { theme } = useTheme();
  const [devices, setDevices] = useState<Device[]>([]);
  const [liveSamples, setLiveSamples] = useState<Sample[]>([]);
  const [tariff, setTariffState] = useState<Tariff>({ rsPerKWh: 62.0 });
  const [todayTotal, setTodayTotal] = useState({ energyKWh: 0, costRs: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadLiveData, 30000); // Poll every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      const [devicesData, tariffData] = await Promise.all([
        getDevices(),
        getTariff(),
      ]);
      
      setDevices(devicesData);
      setTariffState(tariffData);
      await loadLiveData();
      setLoading(false);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load consumption data",
        variant: "destructive",
      });
      setLoading(false);
    }
  };

  const loadLiveData = async () => {
    try {
      const today = format(startOfDay(new Date()), "yyyy-MM-dd'T'HH:mm:ss");
      const now = new Date().toISOString();
      
      const [samples, summary] = await Promise.all([
        getLiveSamples(),
        getConsumptionSummary({ startISO: today, endISO: now }),
      ]);
      
      setLiveSamples(samples);
      setTodayTotal(summary.total);
    } catch (error) {
      console.error('Failed to load live data:', error);
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const getTempColor = (tempC: number, device: Device) => {
    if (!device.tempMaxC || !device.tempMinC) return "text-foreground";
    if (tempC > device.tempMaxC) return "text-error";
    if (tempC < device.tempMinC) return "text-muted-foreground";
    return "text-success";
  };

  const getTempStatus = (tempC: number, device: Device): "OK" | "High" | "Low" | "Unknown" => {
    if (!device.tempMaxC || !device.tempMinC) return "Unknown";
    if (tempC > device.tempMaxC) return "High";
    if (tempC < device.tempMinC) return "Low";
    return "OK";
  };

  const getDeviceEnergy = (deviceId: string): number => {
    // This would come from today's summary in real implementation
    return Math.random() * 5; // Mock
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="Consumption" />
      
      <div className="p-6 space-y-6 flex-1">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Refrigerator Monitoring</h1>
            <p className="text-muted-foreground">Power consumption & temperature tracking</p>
          </div>
          <div className="text-right">
            <div className="text-sm text-muted-foreground">Total Today</div>
            <div className="text-2xl font-bold">{todayTotal.energyKWh.toFixed(2)} kWh</div>
            <div className="text-sm text-muted-foreground">{formatCurrency(todayTotal.costRs)}</div>
          </div>
        </div>

        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="reports">Reports</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {devices.map(device => {
                const sample = liveSamples.find(s => s.deviceId === device.deviceId);
                const status = sample ? getTempStatus(sample.tempC, device) : "Unknown";
                const isStale = sample ? new Date(sample.tsISO) < new Date(Date.now() - 30 * 60 * 1000) : true;
                
                return (
                  <Card key={device.deviceId}>
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="text-base">{device.name}</CardTitle>
                          {device.location && (
                            <p className="text-xs text-muted-foreground">{device.location}</p>
                          )}
                        </div>
                        <Badge 
                          variant={status === "OK" ? "default" : status === "High" ? "destructive" : "secondary"}
                          className="text-xs"
                        >
                          {isStale ? "No Data" : status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {sample ? (
                        <>
                          <div>
                            <div className="flex items-baseline gap-1">
                              <Thermometer className="w-4 h-4" />
                              <span className={`text-3xl font-bold ${getTempColor(sample.tempC, device)}`}>
                                {sample.tempC.toFixed(1)}°C
                              </span>
                            </div>
                            {device.targetTempC && (
                              <p className="text-xs text-muted-foreground mt-1">
                                Target: {device.targetTempC}°C
                              </p>
                            )}
                          </div>
                          
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground flex items-center gap-1">
                                <Zap className="w-3 h-3" />
                                Power Now
                              </span>
                              <span className="font-medium">{sample.powerW.toFixed(0)} W</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground flex items-center gap-1">
                                <TrendingUp className="w-3 h-3" />
                                Today
                              </span>
                              <span className="font-medium">{getDeviceEnergy(device.deviceId).toFixed(2)} kWh</span>
                            </div>
                          </div>

                          <div className="text-xs text-muted-foreground">
                            Last seen {format(new Date(sample.tsISO), "HH:mm:ss")}
                          </div>
                        </>
                      ) : (
                        <div className="text-center text-muted-foreground py-4">
                          <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-50" />
                          <p className="text-sm">No data available</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* History Tab */}
          <TabsContent value="history" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Historical Data</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center text-muted-foreground py-8">
                  <p>History charts and detailed analysis coming soon</p>
                  <p className="text-sm mt-2">Will show temperature & power trends over time</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Reports Tab */}
          <TabsContent value="reports" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-medium">Today</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{todayTotal.energyKWh.toFixed(2)} kWh</div>
                  <p className="text-sm text-muted-foreground">{formatCurrency(todayTotal.costRs)}</p>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-medium">This Week</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{(todayTotal.energyKWh * 7).toFixed(2)} kWh</div>
                  <p className="text-sm text-muted-foreground">{formatCurrency(todayTotal.costRs * 7)}</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-medium">This Month</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{(todayTotal.energyKWh * 30).toFixed(2)} kWh</div>
                  <p className="text-sm text-muted-foreground">{formatCurrency(todayTotal.costRs * 30)}</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-medium">Prev Month</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{(todayTotal.energyKWh * 28).toFixed(2)} kWh</div>
                  <p className="text-sm text-muted-foreground">{formatCurrency(todayTotal.costRs * 28)}</p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Device Breakdown</CardTitle>
                  <Button variant="outline" size="sm">
                    <Download className="w-4 h-4 mr-2" />
                    Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Device</TableHead>
                      <TableHead className="text-right">Energy (kWh)</TableHead>
                      <TableHead className="text-right">% of Total</TableHead>
                      <TableHead className="text-right">Est. Cost</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {devices.map(device => {
                      const energy = getDeviceEnergy(device.deviceId);
                      const percent = (energy / todayTotal.energyKWh) * 100;
                      const cost = energy * tariff.rsPerKWh;
                      
                      return (
                        <TableRow key={device.deviceId}>
                          <TableCell>
                            <div>
                              <div className="font-medium">{device.name}</div>
                              <div className="text-xs text-muted-foreground">{device.location}</div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-medium">{energy.toFixed(2)}</TableCell>
                          <TableCell className="text-right">{percent.toFixed(1)}%</TableCell>
                          <TableCell className="text-right">{formatCurrency(cost)}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Tariff Settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="max-w-sm">
                  <Label>Electricity Rate (Rs per kWh)</Label>
                  <div className="flex gap-2 mt-2">
                    <Input
                      type="number"
                      value={tariff.rsPerKWh}
                      onChange={(e) => setTariffState({ rsPerKWh: parseFloat(e.target.value) || 0 })}
                      step="0.01"
                    />
                    <Button onClick={async () => {
                      await setTariff(tariff);
                      toast({ title: "Success", description: "Tariff updated" });
                    }}>
                      Save
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Device Thresholds</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {devices.map(device => (
                    <Card key={device.deviceId}>
                      <CardHeader>
                        <CardTitle className="text-base">{device.name}</CardTitle>
                      </CardHeader>
                      <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <Label>Target Temp (°C)</Label>
                          <Input
                            type="number"
                            value={device.targetTempC || ''}
                            onChange={(e) => {
                              const updated = devices.map(d => 
                                d.deviceId === device.deviceId 
                                  ? { ...d, targetTempC: parseFloat(e.target.value) || undefined }
                                  : d
                              );
                              setDevices(updated);
                            }}
                          />
                        </div>
                        <div>
                          <Label>Min Temp (°C)</Label>
                          <Input
                            type="number"
                            value={device.tempMinC || ''}
                            onChange={(e) => {
                              const updated = devices.map(d => 
                                d.deviceId === device.deviceId 
                                  ? { ...d, tempMinC: parseFloat(e.target.value) || undefined }
                                  : d
                              );
                              setDevices(updated);
                            }}
                          />
                        </div>
                        <div>
                          <Label>Max Temp (°C)</Label>
                          <Input
                            type="number"
                            value={device.tempMaxC || ''}
                            onChange={(e) => {
                              const updated = devices.map(d => 
                                d.deviceId === device.deviceId 
                                  ? { ...d, tempMaxC: parseFloat(e.target.value) || undefined }
                                  : d
                              );
                              setDevices(updated);
                            }}
                          />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                  <Button onClick={async () => {
                    for (const device of devices) {
                      await updateDevice(device.deviceId, device);
                    }
                    toast({ title: "Success", description: "Thresholds updated" });
                  }}>
                    Save All Thresholds
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
      <Footer />
    </div>
  );
};

export default Consumption;


