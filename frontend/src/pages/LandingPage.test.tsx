import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../i18n/LanguageContext';
import { LandingPage } from './LandingPage';
import { PaymentPlansPage } from './public/PaymentPlansPage';

it('offers separate family and school routes and a reversible demo', async () => {
  localStorage.clear();
  render(<LanguageProvider><MemoryRouter><LandingPage /></MemoryRouter></LanguageProvider>);
  expect(screen.getByRole('link', { name: /Pay school fees/ })).toHaveAttribute('href', '/login?tab=parent');
  expect(screen.getByRole('link', { name: 'Register your school' })).toHaveAttribute('href', '/register');
  await userEvent.click(screen.getByRole('button', { name: /partial payment/ }));
  expect(screen.getByText('ETB 2,800')).toBeInTheDocument();
  expect(screen.getByText('ETB 1,400 still due')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Reset example' }));
  expect(screen.getByText('ETB 2,200 still due')).toBeInTheDocument();
});

it('explains the trial and monthly cost in both languages', async () => {
  localStorage.clear();
  render(<LanguageProvider><MemoryRouter><PaymentPlansPage /></MemoryRouter></LanguageProvider>);
  expect(screen.getByText(/30 days/)).toBeInTheDocument();
  expect(screen.getByText(/2.31 per student/)).toBeInTheDocument();
  await userEvent.click(screen.getByText('አማ'));
  expect(screen.getByText(/30 ቀናት/)).toBeInTheDocument();
});
