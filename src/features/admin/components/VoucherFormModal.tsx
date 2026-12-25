import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import {
  createVoucherFormSchema,
  EMPTY_VOUCHER_FORM,
  toVoucherFormValues,
  VOUCHER_CODE_MAX_LENGTH,
  VOUCHER_DISCOUNT_TYPES,
  type VoucherFormValues,
} from '../schemas';
import type { AdminVoucherItem } from '../types';

export interface VoucherFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  voucher: AdminVoucherItem | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: VoucherFormValues) => void;
  isSubmitting: boolean;
  submitError: string | null;
}

export function VoucherFormModal({
  open,
  mode,
  voucher,
  onOpenChange,
  onSubmit,
  isSubmitting,
  submitError,
}: VoucherFormModalProps) {
  const { t } = useTranslation('admin');
  const isEdit = mode === 'edit' && voucher !== null;
  const minUsageLimit = isEdit && voucher ? Math.max(1, voucher.usedCount) : 1;
  const schema = useMemo(() => createVoucherFormSchema(t, { minUsageLimit }), [t, minUsageLimit]);

  const discountTypeOptions = useMemo(
    () =>
      VOUCHER_DISCOUNT_TYPES.map((value) => ({
        value,
        label: t(`vouchers.discountTypes.${value}`),
      })),
    [t],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    trigger,
    formState: { errors },
  } = useForm<VoucherFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: EMPTY_VOUCHER_FORM,
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    reset(voucher && isEdit ? toVoucherFormValues(voucher) : { ...EMPTY_VOUCHER_FORM });
  }, [open, isEdit, voucher, reset]);

  const discountType = useWatch({ control, name: 'discountType', defaultValue: 'FIXED' });
  const discountValueLabel =
    discountType === 'PERCENT'
      ? t('vouchers.form.discountValueLabelPercent')
      : t('vouchers.form.discountValueLabelFixed');

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? t('vouchers.form.editTitle') : t('vouchers.form.createTitle')}
      description={
        isEdit && voucher
          ? t('vouchers.form.editDescription', { code: voucher.code })
          : t('vouchers.form.createDescription')
      }
      className="max-w-2xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            {t('vouchers.form.cancel')}
          </Button>
          <Button type="submit" form="voucher-form" loading={isSubmitting} disabled={isSubmitting}>
            {isSubmitting
              ? t('vouchers.form.saving')
              : isEdit
                ? t('vouchers.form.submitEdit')
                : t('vouchers.form.submitCreate')}
          </Button>
        </>
      }
    >
      <form
        id="voucher-form"
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto pr-1"
      >
        {submitError ? (
          <div
            role="alert"
            className="rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2 text-small font-medium text-semantic-danger-foreground"
          >
            {submitError}
          </div>
        ) : null}

        <Input
          id="voucher-code"
          label={t('vouchers.form.codeLabel')}
          placeholder={t('vouchers.form.codePlaceholder')}
          helperText={isEdit ? t('vouchers.form.codeEditHelper') : undefined}
          error={errors.code?.message}
          maxLength={VOUCHER_CODE_MAX_LENGTH}
          readOnly={isEdit}
          autoComplete="off"
          className={isEdit ? 'bg-surface-subtle text-text-secondary' : undefined}
          {...register('code')}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Controller
            control={control}
            name="discountType"
            render={({ field, fieldState }) => (
              <Select
                id="voucher-discount-type"
                label={t('vouchers.form.discountTypeLabel')}
                value={field.value}
                onValueChange={(nextValue) => {
                  field.onChange(nextValue);
                  if (errors.discountValue) {
                    void trigger('discountValue');
                  }
                }}
                options={discountTypeOptions}
                error={fieldState.error?.message}
              />
            )}
          />
          <Input
            id="voucher-discount-value"
            type="number"
            min={1}
            max={discountType === 'PERCENT' ? 100 : undefined}
            step="any"
            label={discountValueLabel}
            placeholder={
              discountType === 'PERCENT'
                ? t('vouchers.form.discountValuePlaceholderPercent')
                : t('vouchers.form.discountValuePlaceholderFixed')
            }
            error={errors.discountValue?.message}
            {...register('discountValue')}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            id="voucher-min-order-value"
            type="number"
            min={0}
            step="any"
            label={t('vouchers.form.minOrderValueLabel')}
            placeholder={t('vouchers.form.minOrderValuePlaceholder')}
            error={errors.minOrderValue?.message}
            {...register('minOrderValue')}
          />
          <Input
            id="voucher-max-discount"
            type="number"
            min={0}
            step="any"
            label={t('vouchers.form.maxDiscountLabel')}
            placeholder={t('vouchers.form.maxDiscountPlaceholder')}
            helperText={t('vouchers.form.maxDiscountHelper')}
            error={errors.maxDiscount?.message}
            {...register('maxDiscount')}
          />
        </div>

        <Input
          id="voucher-usage-limit"
          type="number"
          min={minUsageLimit}
          step={1}
          label={t('vouchers.form.usageLimitLabel')}
          placeholder={t('vouchers.form.usageLimitPlaceholder')}
          helperText={
            isEdit && voucher
              ? t('vouchers.form.usageLimitUsedHelper', { used: voucher.usedCount })
              : undefined
          }
          error={errors.usageLimit?.message}
          {...register('usageLimit')}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            id="voucher-start-date"
            type="datetime-local"
            label={t('vouchers.form.startDateLabel')}
            error={errors.startDate?.message}
            {...register('startDate')}
          />
          <Input
            id="voucher-end-date"
            type="datetime-local"
            label={t('vouchers.form.endDateLabel')}
            error={errors.endDate?.message}
            {...register('endDate')}
          />
        </div>

        <label className="flex items-start gap-2.5 rounded-md border border-border-default bg-surface-subtle px-3 py-2.5 text-body text-text-primary">
          <input
            type="checkbox"
            aria-label={t('vouchers.form.activeLabel')}
            aria-describedby="voucher-active-helper"
            className="mt-0.5 size-4 shrink-0 rounded border-border-default accent-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            {...register('isActive')}
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-semibold">{t('vouchers.form.activeLabel')}</span>
            <span id="voucher-active-helper" className="text-small text-text-muted">
              {t('vouchers.form.activeHelper')}
            </span>
          </span>
        </label>
      </form>
    </Modal>
  );
}
