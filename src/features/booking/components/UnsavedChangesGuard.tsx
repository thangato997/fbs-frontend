import { useContext, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { UNSAFE_DataRouterContext, useBlocker, type BlockerFunction } from 'react-router';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';

export interface UnsavedChangesGuardProps {
  /** Enables the native `beforeunload` warning (typically while the form is dirty). */
  when: boolean;
  /** Dynamic in-app navigation check passed to React Router's data-router blocker. */
  shouldBlock: BlockerFunction;
}

function DataRouterLeaveBlocker({ shouldBlock }: { shouldBlock: BlockerFunction }) {
  const { t } = useTranslation('booking');
  const blocker = useBlocker(shouldBlock);

  if (blocker.state !== 'blocked') {
    return null;
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) {
          blocker.reset();
        }
      }}
      title={t('passengerForm.leaveConfirm.title')}
      description={t('passengerForm.leaveConfirm.description')}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => blocker.reset()}>
            {t('passengerForm.leaveConfirm.stay')}
          </Button>
          <Button type="button" variant="destructive" onClick={() => blocker.proceed()}>
            {t('passengerForm.leaveConfirm.leave')}
          </Button>
        </>
      }
    >
      <p className="text-body text-text-secondary">{t('passengerForm.leaveConfirm.details')}</p>
    </Modal>
  );
}

/**
 * Warns before leaving the passenger form with unsaved changes:
 * - `beforeunload` for tab close / refresh
 * - React Router data-router blocker + confirmation modal for in-app navigation
 */
export function UnsavedChangesGuard({ when, shouldBlock }: UnsavedChangesGuardProps) {
  useEffect(() => {
    if (!when) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [when]);

  const dataRouterContext = useContext(UNSAFE_DataRouterContext);
  if (!dataRouterContext) {
    return null;
  }

  return <DataRouterLeaveBlocker shouldBlock={shouldBlock} />;
}
