import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LanguageToggle } from './LanguageToggle';
import { LanguageProvider, useLanguage } from '../../i18n/LanguageContext';

const TranslatedProbe = () => {
  const { language, t } = useLanguage();
  return (
    <div>
      <span data-testid="lang">{language}</span>
      <span data-testid="pay-label">{t('payNow')}</span>
      <LanguageToggle />
    </div>
  );
};

describe('LanguageToggle & LanguageProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'en';
  });

  it('switches between English and Amharic, updates localStorage and document lang', async () => {
    const user = userEvent.setup();

    render(
      <LanguageProvider>
        <TranslatedProbe />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('lang')).toHaveTextContent('en');
    expect(screen.getByTestId('pay-label')).toHaveTextContent('Pay Now');

    await user.click(screen.getByRole('button', { name: 'አማ' }));

    expect(screen.getByTestId('lang')).toHaveTextContent('am');
    expect(screen.getByTestId('pay-label')).toHaveTextContent('አሁን ይክፈሉ');
    expect(localStorage.getItem('schoolpay_language')).toBe('am');
    expect(document.documentElement.lang).toBe('am');

    await user.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByTestId('lang')).toHaveTextContent('en');
    expect(localStorage.getItem('schoolpay_language')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
