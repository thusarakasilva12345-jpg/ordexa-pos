import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Package, AlertCircle, Tag } from "lucide-react";
import { ItemSearchResult } from "@/lib/itemsApi";
import { useTheme } from "@/contexts/ThemeContext";
import { useLongPress } from "@/hooks/useLongPress";

interface ItemCardProps {
  item: ItemSearchResult;
  onClick: (item: ItemSearchResult) => void;
  onLongPress: (item: ItemSearchResult) => void;
  cartQuantity?: number;
}

export function ItemCard({ item, onClick, onLongPress, cartQuantity = 0 }: ItemCardProps) {
  const themeContext = useTheme();
  const currentTheme = themeContext?.currentTheme || {
    name: 'Default',
    colors: {
      gradientCSS: 'background: #333',
      primaryDark: 'text-blue-600',
      primary: '#333',
      secondary: '#444',
      gradient: ''
    },
    value: 'default',
    label: 'Default',
    color: '#333'
  };

  // Calculate remaining stock (original stock - quantity in cart)
  const remainingStock = item.currentStock - cartQuantity;

  const isLowStock = remainingStock < 10;
  const isOutOfStock = remainingStock <= 0;

  // Format price to always show 2 decimal places
  const formatPrice = (price: number) => {
    return price.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Format stock quantity - remove all decimals for stock display
  const formatStock = (stock: number) => {
    return Math.floor(Number(stock)).toString();
  };

  const handleClick = () => {
    // Allow click - stock validation is done by parent component (SellingNew.tsx)
    // which respects the allowSellingOverStock setting
    onClick(item);
  };

  const handleLongPress = () => {
    // Allow long press - stock validation is done by parent component
    onLongPress(item);
  };

  const longPressHandlers = useLongPress(handleLongPress, handleClick, {
    delay: 500,
    isPreventDefault: true
  });

  return (
    <Card
      className={cn(
        "group cursor-pointer transition-all duration-200 hover:shadow-lg hover:-translate-y-1 border-2 hover:border-primary overflow-hidden select-none",
        isOutOfStock && "opacity-60"
      )}
      {...longPressHandlers}
    >
      {/* Image Placeholder */}
      <div
        className="h-32 flex items-center justify-center relative pointer-events-none"
        style={{ background: currentTheme.colors.gradientCSS }}
      >
        <Package className="w-12 h-12 text-white/80" />

        {/* Discount Badge - Top Left, Most Prominent */}
        {item.hasActiveDiscount && item.discountPercent && item.discountPercent > 0 && (
          <div className="absolute top-0 left-0 bg-red-600 text-white font-black px-3 py-2 rounded-br-xl shadow-lg animate-pulse">
            <div className="flex items-center gap-1">
              <Tag className="w-4 h-4" />
              <span className="text-lg">{item.discountPercent}% OFF</span>
            </div>
            {item.discountReason && (
              <div className="text-xs font-normal mt-0.5 opacity-90">
                {item.discountReason}
              </div>
            )}
          </div>
        )}

        {/* Stock Badge */}
        {/* Stock Badge */}
        {remainingStock === 0 ? (
          <Badge className="absolute top-2 right-2 bg-red-600 text-white border-none">
            <AlertCircle className="w-3 h-3 mr-1" />
            Out of Stock
          </Badge>
        ) : remainingStock < 0 ? (
          <Badge className="absolute top-2 right-2 bg-red-600 text-white border-none font-bold">
            <AlertCircle className="w-3 h-3 mr-1" />
            Stock: {formatStock(remainingStock)}
          </Badge>
        ) : isLowStock ? (
          <Badge className="absolute top-2 right-2 bg-yellow-600 text-white border-none">
            <AlertCircle className="w-3 h-3 mr-1" />
            Low Stock: {formatStock(remainingStock)}
          </Badge>
        ) : (
          <Badge className="absolute top-2 right-2 bg-green-600 text-white border-none">
            In Stock: {formatStock(remainingStock)}
          </Badge>
        )}

        {/* Cart quantity indicator */}
        {cartQuantity > 0 && (
          <Badge className="absolute bottom-2 right-2 bg-orange-600 text-white border-none font-bold">
            In Cart: {cartQuantity}
          </Badge>
        )}

        {/* Dual-mode indicator for ice cream items */}
        {item.canSellByScoop && item.canSellDirect && (
          <Badge className="absolute bottom-2 left-2 bg-blue-600 text-white border-none text-xs">
            🍦 Dual Mode
          </Badge>
        )}
      </div>

      {/* Content */}
      <div className="p-3 space-y-2 pointer-events-none">
        {/* Item Name */}
        <h3 className="font-bold text-base leading-tight line-clamp-2 min-h-[2.5rem] group-hover:text-primary">
          {item.itemName}
        </h3>

        {/* Category & Code */}
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="truncate">{item.categoryName}</span>
          <span className="font-mono">{item.itemCode}</span>
        </div>

        {/* Price - with discount display */}
        <div className="flex items-center justify-between pt-2 border-t">
          {item.canSellByScoop && item.canSellDirect ? (
            <div className="flex flex-col w-full">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Scoop:</span>
                <span className="font-semibold">Rs. {formatPrice(Number(item.scoopPrice || 0))}</span>
              </div>
              <div className="flex justify-between text-xs text-muted-foreground mt-1">
                <span>Container:</span>
                <span className="font-semibold">Rs. {formatPrice(Number(item.containerPrice || 0))}</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col w-full">
              <span className="text-sm text-muted-foreground">Price:</span>
              {item.hasActiveDiscount && item.discountedPrice ? (
                <div className="flex items-center gap-2">
                  {/* Strikethrough original price */}
                  <span className="text-lg text-muted-foreground line-through">
                    Rs. {formatPrice(Number(item.sellingPrice || 0))}
                  </span>
                  {/* Discounted price - prominent */}
                  <span className={cn(
                    "text-lg font-black text-red-600"
                  )}>
                    Rs. {formatPrice(Number(item.discountedPrice))}
                  </span>
                </div>
              ) : (
                <span className={cn(
                  "text-lg font-bold bg-gradient-to-r bg-clip-text text-transparent",
                  currentTheme.colors.primaryDark
                )}>
                  Rs. {formatPrice(Number(item.sellingPrice || 0))}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Barcode if available */}
        {item.barcode && (
          <div className="text-xs text-muted-foreground font-mono text-center pt-1 border-t">
            {item.barcode}
          </div>
        )}
      </div>
    </Card>
  );
}
