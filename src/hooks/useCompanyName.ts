import { useState, useEffect } from 'react';

const STORAGE_KEY = 'company_name';
const DEFAULT_NAME = 'ON THE WAY';

export function useCompanyName() {
  const [companyName, setCompanyNameState] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEY) || DEFAULT_NAME;
  });

  useEffect(() => {
    const handleUpdate = (event: CustomEvent) => {
      const newName = event.detail.companyName;
      setCompanyNameState(newName);
    };

    window.addEventListener('company-name-updated' as any, handleUpdate);
    
    return () => {
      window.removeEventListener('company-name-updated' as any, handleUpdate);
    };
  }, []);

  const setCompanyName = (name: string) => {
    localStorage.setItem(STORAGE_KEY, name);
    setCompanyNameState(name);
    window.dispatchEvent(new CustomEvent('company-name-updated', { 
      detail: { companyName: name } 
    }));
  };

  return { companyName, setCompanyName };
}
