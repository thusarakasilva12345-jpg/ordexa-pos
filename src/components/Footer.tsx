import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Package } from "lucide-react";

const Footer = () => {
  return (
    <footer className="border-t border-border bg-card mt-auto">
      <div className="container mx-auto px-4 py-4">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex flex-col md:flex-row gap-2 text-sm text-muted-foreground">
            <p>© 2025 Ordexia. All rights reserved.</p>
            <p>
              Developed by <a href="http://ordexia.thesistechhub.com/" target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground hover:underline">Ordexia</a> & Power By <a href="https://www.thesistechhub.com/" target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground hover:underline">ThesisTechHub</a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
