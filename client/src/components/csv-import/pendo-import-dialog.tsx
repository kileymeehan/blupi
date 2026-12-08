import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PendoCSVImport } from './pendo-csv-import';

interface PendoImportDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PendoImportDialog({ isOpen, onOpenChange }: PendoImportDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import Data</DialogTitle>
          <DialogDescription>
            Create a customer journey blueprint from Pendo funnel data
          </DialogDescription>
        </DialogHeader>
        {/* The wizard renders each step as a Card; flatten it so the modal is the only frame. */}
        <div className="[&>div]:max-w-none [&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent [&>div]:shadow-none [&>div>div]:px-0 [&>div>div:first-child]:pt-0 [&>div>div:last-child]:pb-0 [&>div>div:last-child]:border-t-2 [&>div>div:last-child]:border-ds-line [&>div>div:last-child]:pt-5 [&_h3]:text-base [&_h3]:font-black [&_h3]:uppercase [&_h3]:tracking-widest">
          <PendoCSVImport onClose={() => onOpenChange(false)} />
        </div>
      </DialogContent>
    </Dialog>
  );
}