import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AppShell } from './components/layout/AppShell'
import { Activity } from './pages/Activity'
import { Brands } from './pages/Brands'
import { BillDrafts } from './pages/BillDrafts'
import { Categories } from './pages/Categories'
import { Dashboard } from './pages/Dashboard'
import { Expenses } from './pages/Expenses'
import { Login } from './pages/Login'
import { AddProduct } from './pages/AddProduct'
import { EditProduct } from './pages/EditProduct'
import { OverallReport } from './pages/OverallReport'
import { ReportCategoryProducts } from './pages/ReportCategoryProducts'
import { Products } from './pages/Products'
import { AddStock } from './pages/AddStock'
import { StockMovement } from './pages/StockMovement'
import { Stocks } from './pages/Stocks'
import { AddSupplier } from './pages/AddSupplier'
import { Suppliers } from './pages/Suppliers'
import { ViewSupplier } from './pages/ViewSupplier'
import { ServiceIncome } from './pages/ServiceIncome'
import { NewMobileBill } from './pages/NewMobileBill'
import { NewAccessoryBill } from './pages/NewAccessoryBill'
import { NewServiceBill } from './pages/NewServiceBill'
import { AuthedLayout } from './routes/AuthedLayout'
import { Exchanges } from './pages/Exchanges'
import { NewExchange } from './pages/NewExchange'

const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  {
    path: '/',
    element: <AuthedLayout />,
    children: [
      {
        element: <AppShell />,
        children: [
          {
            index: true,
            element: <Dashboard />,
            handle: {
              title: 'Dashboard',
              subtitle: 'KPIs and trends for the selected date range',
            },
          },
          {
            path: 'reports',
            element: <OverallReport />,
            handle: {
              title: 'Overall report',
              subtitle: 'Executive P&L, margin by SKU, charts, and full CSV export',
            },
          },
          {
            path: 'reports/category/:categoryId',
            element: <ReportCategoryProducts />,
            handle: {
              title: 'Category sold products',
              subtitle: 'Products sold in a category for the selected date range',
            },
          },
          {
            path: 'expenses',
            element: <Expenses />,
            handle: { title: 'Expenses', subtitle: 'Overhead categories, bills, and payments' },
          },
          {
            path: 'service-income',
            element: <ServiceIncome />,
            handle: {
              title: 'Sales & service',
              subtitle: 'Sales and service history (separate from billing apps); read-only line detail',
            },
          },
          {
            path: 'service-income/drafts',
            element: <BillDrafts />,
            handle: {
              title: 'Bill drafts',
              subtitle: 'Saved sales and service bill drafts',
            },
          },
          {
            path: 'service-income/new-mobile',
            element: <NewMobileBill />,
            handle: {
              title: 'New sales bill',
              subtitle: 'Create a mobile invoice with product master auto-fetch',
            },
          },
          {
            path: 'service-income/new-mobile/draft/:draftId',
            element: <NewMobileBill />,
            handle: {
              title: 'Sales bill draft',
              subtitle: 'Continue editing your saved sales bill draft',
            },
          },
          {
            path: 'service-income/new-accessory',
            element: <NewAccessoryBill />,
            handle: {
              title: 'New accessory bill',
              subtitle: 'Create an accessory invoice with product master auto-fetch',
            },
          },
          {
            path: 'service-income/new-accessory/draft/:draftId',
            element: <NewAccessoryBill />,
            handle: {
              title: 'Accessory bill draft',
              subtitle: 'Continue editing your saved accessory bill draft',
            },
          },
          {
            path: 'exchanges',
            element: <Exchanges />,
            handle: {
              title: 'Exchanges',
              subtitle: 'Device exchange and buy-old-device records',
            },
          },
          {
            path: 'exchanges/new',
            element: <NewExchange />,
            handle: {
              title: 'New exchange',
              subtitle: 'Record a device exchange or buy-old-device transaction',
            },
          },
          {
            path: 'exchanges/:id/edit',
            element: <NewExchange />,
            handle: {
              title: 'Edit exchange',
              subtitle: 'Update exchange record details',
            },
          },
          {
            path: 'service-income/new-service',
            element: <NewServiceBill />,
            handle: {
              title: 'New service bill',
              subtitle: 'Create a service bill with supplier auto-fetch',
            },
          },
          {
            path: 'service-income/new-service/draft/:draftId',
            element: <NewServiceBill />,
            handle: {
              title: 'Service bill draft',
              subtitle: 'Continue editing your saved service bill draft',
            },
          },
          {
            path: 'categories',
            element: <Categories />,
            handle: { title: 'Categories', subtitle: 'Taxonomy and ordering' },
          },
          {
            path: 'brands',
            element: <Brands />,
            handle: { title: 'Brands', subtitle: 'Manufacturer master' },
          },
          {
            path: 'products/new',
            element: <AddProduct />,
            handle: { title: 'New product', subtitle: 'Add a SKU to the catalog' },
          },
          {
            path: 'products/:productId/edit',
            element: <EditProduct />,
            handle: { title: 'Edit product', subtitle: 'Update catalog fields and pricing' },
          },
          {
            path: 'products',
            element: <Products />,
            handle: { title: 'Products', subtitle: 'Catalog, pricing, and flags' },
          },
          {
            path: 'stocks/new',
            element: <AddStock />,
            handle: { title: 'Add stock', subtitle: 'Receive inventory by product and supplier' },
          },
          {
            path: 'stocks',
            element: <Stocks />,
            handle: { title: 'Stocks', subtitle: 'Inbound receipts and quantities' },
          },
          {
            path: 'stocks/movement/:productId',
            element: <StockMovement />,
            handle: { title: 'Stock movement', subtitle: 'Stock updates and sold history by product' },
          },
          {
            path: 'suppliers/new',
            element: <AddSupplier />,
            handle: { title: 'New supplier', subtitle: 'Add a wholesale or local partner' },
          },
          {
            path: 'suppliers/:supplierId',
            element: <ViewSupplier />,
            handle: { title: 'Supplier', subtitle: 'Products and payment history' },
          },
          {
            path: 'suppliers',
            element: <Suppliers />,
            handle: { title: 'Suppliers', subtitle: 'Wholesale and local partners' },
          },
          {
            path: 'activity',
            element: <Activity />,
            handle: { title: 'Activity', subtitle: 'Operational audit trail' },
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

export default function App() {
  return (
    <>
      <RouterProvider router={router} />
      <Toaster richColors closeButton />
    </>
  )
}
