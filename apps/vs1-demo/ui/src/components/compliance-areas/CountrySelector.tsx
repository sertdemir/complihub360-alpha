import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Typography } from '../ui/Typography';
import { SelectMenu, type SelectMenuOption } from '../ui/SelectMenu';
import { COUNTRY_OPTIONS, isCountryCode } from './types';
import type { CountryCode } from './types';

interface CountrySelectorProps {
  value: CountryCode;
  onChange: (next: CountryCode) => void;
  /** Compact variant for the sticky area switcher; inline = label left of the
   *  picker, no hint (the /compliance hero "Schaufenster", 2026-12-09). */
  size?: 'md' | 'sm' | 'inline';
}

// ─── Market picker ───────────────────────────────────────────────────────────
// This is a value picker, so it is a SelectMenu — the Compass listbox, which
// already carries the whole keyboard contract (arrows with wrap, Home/End,
// Enter, Escape, Tab, aria-activedescendant) and an icon slot the flag drops
// straight into.
//
// It briefly reimplemented all of that by hand here. The rewrite was prompted
// by a real defect — the original announced role="listbox" and aria-haspopup
// while offering no keyboard navigation at all — but implementing the contract
// locally was the wrong fix for it: SelectMenu had shipped that contract long
// before, and a second copy is a second thing to keep correct.
//
// What stays local is layout, not behaviour: the caption above and the hint
// below belong to this control's placement on the page, not to the widget.
export function CountrySelector({ value, onChange, size = 'md' }: CountrySelectorProps) {
  const { t } = useTranslation('common');
  const compact = size === 'sm';

  const options: SelectMenuOption[] = useMemo(
    () =>
      COUNTRY_OPTIONS.map((o) => ({
        value: o.code,
        label: t(o.labelKey, o.fallback),
        // The flag is decoration on top of the label it accompanies — announcing
        // it would have a screen reader read the country twice.
        icon: (
          <span className="text-lg leading-none" aria-hidden>
            {o.flag}
          </span>
        ),
      })),
    [t],
  );

  const select = (
    <SelectMenu
      options={options}
      value={value}
      onChange={(next) => {
        if (isCountryCode(next)) onChange(next);
      }}
      inputSize={compact ? 'sm' : 'md'}
      id={compact ? 'country-select-compact' : 'country-select'}
      aria-labelledby={compact ? 'country-select-compact-label' : undefined}
    />
  );

  if (size === 'inline') {
    return (
      <div className="flex items-center gap-3">
        <label
          htmlFor="country-select"
          className="shrink-0 font-sans text-caption font-semibold uppercase tracking-wider text-fg-tertiary"
        >
          {t('compliance.country.label', 'Your primary market')}
        </label>
        <div className="w-[220px]">{select}</div>
      </div>
    );
  }

  if (compact) {
    return (
      <div className="w-[190px]">
        <span className="sr-only" id="country-select-compact-label">
          {t('compliance.country.label', 'Your primary market')}
        </span>
        {select}
      </div>
    );
  }

  // Full width since the hero redesign (2026-08-26): the md variant sits inside
  // the hero's white market card, which owns the width.
  return (
    <div className="flex w-full flex-col items-stretch">
      <label
        htmlFor="country-select"
        className="mb-2 font-sans text-caption font-semibold uppercase tracking-wider text-fg-tertiary"
      >
        {t('compliance.country.label', 'Your primary market')}
      </label>

      {select}

      <Typography variant="caption" className="mt-2 leading-snug text-fg-tertiary">
        {t('compliance.country.hint', 'Switches statutes, penalties and deadlines to that market.')}
      </Typography>
    </div>
  );
}
