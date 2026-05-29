'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type ModalOptions = {
  title?: string;
  className?: string;
};

type ModalState = {
  openModal: (content: ReactNode, options?: ModalOptions) => void;
  closeModal: () => void;
};

const ModalCtx = createContext<ModalState | null>(null);

export const ModalProvider = ({ children }: { children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState<ReactNode>(null);
  const [options, setOptions] = useState<ModalOptions>({});

  const openModal = useCallback((node: ReactNode, opts: ModalOptions = {}) => {
    setContent(node);
    setOptions(opts);
    setOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setOpen(false);
  }, []);

  const value = useMemo<ModalState>(
    () => ({ openModal, closeModal }),
    [openModal, closeModal]
  );

  return (
    <ModalCtx.Provider value={value}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={options.className}>
          {options.title && (
            <DialogHeader>
              {options.title && <DialogTitle>{options.title}</DialogTitle>}
            </DialogHeader>
          )}
          {content}
        </DialogContent>
      </Dialog>
    </ModalCtx.Provider>
  );
};

export const useModal = (): ModalState => {
  const ctx = useContext(ModalCtx);
  if (!ctx) throw new Error('useModal must be used within ModalProvider');
  return ctx;
};
