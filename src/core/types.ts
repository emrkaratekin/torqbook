export type VehicleKind = 'car' | 'motorcycle';
export type ShopKind = VehicleKind | 'both';
export type BodyType = 'sedan' | 'hatchback' | 'suv' | 'van' | 'naked' | 'scooter';
export type Fuel = '' | 'petrol' | 'diesel' | 'lpg' | 'hybrid' | 'electric';
export type OrderStatus = 'waiting' | 'working' | 'ready' | 'delivered';
export type WorkAction = 'replaced' | 'repaired' | 'painted' | 'checked';
export type PaymentMethod = 'cash' | 'card' | 'transfer';
export type Locale = 'en' | 'de' | 'pl' | 'ru' | 'tr';
export type Currency = 'USD' | 'EUR' | 'GBP' | 'PLN' | 'RUB' | 'TRY';
export type DistanceUnit = 'km' | 'mi';
export type Theme = 'system' | 'light' | 'dark';
export type TemplateId = 'ready' | 'quote' | 'service' | 'inspection' | 'balance';

export interface CustomTemplate {
  id: string;
  name: string;
  text: string;
}

export interface Settings {
  ready: boolean;
  locale: Locale;
  currency: Currency;
  distance: DistanceUnit;
  /** Country calling code, digits only. Used to build WhatsApp links. */
  dialCode: string;
  shop: ShopKind;
  name: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  taxId: string;
  logo: string;
  receiptNote: string;
  theme: Theme;
  /** Number of vehicles the shop can work on at once. The load gauge reads against it. */
  bays: number;
  /** Monthly takings goal. 0 means "derive one from the last months". */
  monthlyTarget: number;
  hourlyRate: number;
  templates: Record<TemplateId, string>;
  customTemplates: CustomTemplate[];
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  email: string;
  note: string;
  createdAt: string;
}

export interface Vehicle {
  id: number;
  customerId: number | null;
  kind: VehicleKind;
  body: BodyType;
  plate: string;
  make: string;
  model: string;
  year: number | null;
  engine: string;
  fuel: Fuel;
  vin: string;
  engineNo: string;
  inspectionDate: string;
  inspectionNotified: string;
  note: string;
  createdAt: string;
  /** Date the vehicle was archived, or an empty string while it is active. */
  archivedAt: string;
}

export interface Part {
  id: number;
  name: string;
  sku: string;
  supplier: string;
  location: string;
  stock: number;
  /** At or below this number the part shows up on the reorder list. */
  minimum: number;
  cost: number;
  price: number;
  note: string;
}
export type MovementReason = 'opening' | 'purchase' | 'used' | 'returned' | 'correction';
export interface StockMovement {
  id: number;
  partId: number;
  date: string;
  change: number;
  reason: MovementReason;
  orderId: number | null;
}

export interface WorkItem {
  zone: string;
  /** Catalogue id of the job. Empty for a job typed by hand, which is then named by `name`. */
  job: string;
  name: string;
  action: WorkAction;
  note: string;
  /** Part taken from stock for this job, if any. */
  partId: number | null;
  partQty: number;
  partName: string;
  parts: number;
  labour: number;
  photo: string;
}

export interface Payment {
  id: number;
  date: string;
  amount: number;
  method: PaymentMethod;
}

export interface Order {
  id: number;
  no: number;
  vehicleId: number;
  /** Owner at the time of the visit, so debts stay with them if the vehicle is sold. */
  customerId: number | null;
  date: string;
  odometer: number | null;
  complaint: string;
  note: string;
  status: OrderStatus;
  nextDate: string;
  nextOdometer: number | null;
  nextNotified: string;
  discount: number;
  items: WorkItem[];
  /** ISO time the job clock was started, or an empty string while it is stopped. */
  clockStarted: string;
  clockSeconds: number;
  payments: Payment[];
}

export interface Database {
  version: 1;
  /** Set while the sample records of the demo are loaded. */
  demo?: boolean;
  lastId: number;
  lastOrderNo: number;
  settings: Settings;
  customers: Customer[];
  vehicles: Vehicle[];
  orders: Order[];
  parts: Part[];
  movements: StockMovement[];
}

/** A vehicle joined with the customer it belongs to. */
export interface VehicleView extends Vehicle {
  customer: Customer | null;
}
export interface OrderView extends Order {
  vehicle: VehicleView;
}
export interface View extends Omit<Database, 'vehicles' | 'orders'> {
  vehicles: VehicleView[];
  orders: OrderView[];
}
