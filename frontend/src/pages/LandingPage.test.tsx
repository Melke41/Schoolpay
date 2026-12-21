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
  expect(screen.getByText(/5.31 per student/)).toBeInTheDocument();
  await userEvent.click(screen.getByText('አማ'));
  expect(screen.getByText(/30 ቀናት/)).toBeInTheDocument();
});

it('only posts confirmed amounts, and keeps each billing period separate', async () => {
  localStorage.clear();
  render(<LanguageProvider><MemoryRouter><LandingPage /></MemoryRouter></LanguageProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByText('Simulate failure'));
  expect(screen.getByText('ETB 2,600')).toBeInTheDocument();
  await user.click(screen.getByText('Delay confirmation'));
  expect(screen.queryByText('Download sample receipt')).toBeNull();
  expect(screen.getByText('ETB 2,600')).toBeInTheDocument();
  await user.click(screen.getByText('Simulate confirmation'));
  expect(screen.getByText('ETB 5,100')).toBeInTheDocument();
  expect(screen.getByText('Download sample receipt')).toHaveAttribute('download','DEMO-G5-M1-receipt.txt');
  await user.selectOptions(screen.getByLabelText('Billing month'), '1');
  expect(screen.queryByText('Download sample receipt')).toBeNull();
  await user.click(screen.getByText('Pay ETB 800'));
  expect(screen.getAllByText(/ETB 1,700/)[0]).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Billing month'), '0');
  expect(screen.getByText('ETB 5,100')).toBeInTheDocument();
});
it('records cash and applies the sibling discount to tuition alone', async () => {
  localStorage.clear();
  render(<LanguageProvider><MemoryRouter><LandingPage /></MemoryRouter></LanguageProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByText('Record cash'));
  expect(screen.getByText('✓ Cash · ETB 2,500')).toBeInTheDocument();
  await user.click(screen.getByText('Reset this class and month'));
  await user.click(screen.getByText('10% sibling discount'));
  expect(screen.getByText('✓ Digital · ETB 2,300')).toBeInTheDocument();
});
