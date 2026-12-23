# FinTrack Pro

Create a professional, modern Project-Based Enterprise Accounting and Billing Web Application for my business. The app must match the exact sidebar navigation structure and specific expense breakdown specified below. 

Theme: Clean, elite Teal & Charcoal tech-dashboard layout.

Strict Requirement: There is NO traditional stock inventory tracking. The system focuses strictly on tracking projects, sales, billing lifecycle, dynamic expenses, and financial accountability.

Please build the application with the exact Sidebar Navigation Menu matching this structure:

1. DASHBOARD

- Summary KPI Cards: Total Invoiced, Total Received, Total Outstanding Balance, Total Expenses Logged, and Net Tax/VAT Payable.

- Quick action buttons to create an Invoice or log an Expense.

2. PROFIT (Project-Wise P&L)

- A dedicated profitability screen showing a table of all active contracts.

- Columns: Project/Client Name | Total Contract/LPO Value | Actual Billed Amount | Total Paid/Received | Total Expenses | Net Profit/Loss (Total Billed - Total Expenses) | Profit Margin %.

3. INVOICES

- Generate and manage Tax Invoices linked to specific Clients/Projects and LPO Numbers.

- Fields: Invoice No (Auto-generated YYYYMMDD-INV01), Invoice Date, Client/Project Dropdown, LPO/PO Number, Item Description, Qty, Unit Price, Tax/VAT (5%), Subtotal, Grand Total.

- Include full Partial Payments support inside each invoice to log client installments (Voucher No, Date, Payment Mode, Bank Name, Partial Amount Received). This must automatically reduce the client's outstanding balance.

- Print-ready or PDF export layout view for client sharing.

4. QUOTATIONS

- Create and manage formal proposals.

- Fields: Quote No (Auto YYYYMMDD-QT01), Date, Valid Until, Customer Dropdown, Item Grid (Description, Qty, Unit, Unit Price, VAT 5%, Total).

- Statuses: Draft, Sent, Approved, Rejected. Approved quotes must have a 1-click option to "Convert to Project/Invoice".

5. CLIENTS

- Client Database CRM to add/edit customer profiles.

- Fields: Client ID, Client/Company Name, Contact Person, Phone, Email, Site Location Address.

- Clicking on a client reveals their active projects and historical invoice records.

6. PRODUCTS (Services & Items Register)

- Since there is no inventory tracking, this acts as a master list/catalog of standardized services or fabrication profiles I sell (e.g., Slimline Sliding Door Frame, Double Glazed Glass Panels, Custom Structural Brackets, Site Installation Labor).

- Fields: Product/Service Name, Standard Unit (Pcs, Sft, Job, Lot), Base Unit Price, Description. These products should be selectable as shortcuts when building Invoices or Quotations.

7. EXPENSES (Specific Category Breakdown)

- A highly detailed expenditure tracking screen. Expenses must be explicitly segregated into these 4 main categories via a mandatory dropdown or separate tab views:

  * Material Expense (For raw materials like aluminum profiles, glass, accessories, hardware)

  * Petrol Expense (For transportation, site visits, fuel, delivery vehicle costs)

  * Rent Expense (For workshop rent, office space, or machine rentals)

  * Other Expense (For miscellaneous utilities, general overheads, tool replacements)

- Fields: Expense ID, Date, Linked Project/Client Name (or select 'General/Overhead'), Vendor Name, Expense Category (Dropdown with the 4 choices above), Invoice/Receipt Ref, Amount (Excl. Tax), Paid VAT (5%), Total Expense Amount.

8. REPORTS

- Comprehensive Financial Summary and Tax reporting screen.

- Quarterly/Monthly Tax/VAT Report: Displays Output VAT (collected from invoices) vs Input VAT (paid out through the 4 expense types), and calculates Net VAT Payable to authority.

- Expense Analysis charts showing a breakdown of spending across Material, Petrol, Rent, and Other expenses.

9. STATEMENTS (Customer Statement of Account - SOA)

- Select a Customer/Project to view a real-time running ledger statement.

- Grid Columns: Doc Date | Project Name | Invoice Ref | LPO/PO No | Full LPO Amount | Invoice Billed | Partial Paid Amount | Running Balance Due (Calculated as: Previous Balance + Invoice Billed - Partial Paid).

10. SETTINGS

- Configuration settings for Company Profile Name, Logo Upload placeholder, Default Currency, Default Tax/VAT rate, Bank Payment Details for Invoice Footers.

Please generate rich sample mock data matching 2-3 fabrication projects showing quotes converting, split installment collections, explicitly tracked material/petrol/rent expenses, and running account balances so the software is completely visual and professional from the first build.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://finance-weave-desk.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/1cfc1a9d-3950-4b61-82b8-90f1085e5b21).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
