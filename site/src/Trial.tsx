import trial from "../data/trial.json";

interface Side {
  imports: boolean;
  opens: boolean;
  /** One text per row, "1" for a cell that can be read. Empty when no list could be found. */
  grid: string[];
  save: string;
  lost: string[];
  blank: string[];
}
interface Customer {
  id: string;
  who: string;
  where: string;
  list: string;
  columns: string[];
  rows: number;
  asis: Side;
  patched: Side;
}
const customers = trial.customers as Customer[];

const cellsOf = (side: Side) => side.grid.join("").split("1").length - 1;
const allCells = customers.reduce((sum, customer) => sum + customer.rows * customer.columns.length, 0);
const full = (customer: Customer, side: Side) => side.imports && cellsOf(side) === customer.rows * customer.columns.length;

const sum = (key: "asis" | "patched") => ({
  opens: customers.filter((customer) => customer[key].imports && customer[key].opens).length,
  full: customers.filter((customer) => full(customer, customer[key])).length,
  saves: customers.filter((customer) => customer[key].imports && customer[key].save === "saved").length,
  cells: customers.reduce((total, customer) => total + (customer[key].imports ? cellsOf(customer[key]) : 0), 0),
});
export const totals = { asis: sum("asis"), patched: sum("patched"), customers: customers.length, cells: allCells };

export function Trial() {
  return (
    <section id="trial" aria-labelledby="trial-title">
      <h2 id="trial-title">Ten customers, one list each</h2>
      <p className="lead">
        Each grid is a customer's own list, and each square is one cell of it. <b className="key-on">Green</b> can be read in the app. <b className="key-held">Grey</b> can be read only after I corrected the app's name by hand. <b className="key-off">Red</b> stays empty.
      </p>

      <dl className="score">
        <div>
          <dt>Apps that open</dt>
          <dd>
            <s>
              {totals.asis.opens} of {totals.customers}
            </s>
            <strong>
              {totals.patched.opens} of {totals.customers}
            </strong>
          </dd>
        </div>
        <div>
          <dt>Cells that can be read</dt>
          <dd>
            <s>
              {totals.asis.cells} of {totals.cells}
            </s>
            <strong>
              {totals.patched.cells} of {totals.cells}
            </strong>
          </dd>
        </div>
        <div>
          <dt>Lists with every column filled</dt>
          <dd>
            <s>
              {totals.asis.full} of {totals.customers}
            </s>
            <strong>
              {totals.patched.full} of {totals.customers}
            </strong>
          </dd>
        </div>
      </dl>
      <p className="legend">
        <s>Template as it is</s> <strong>Patched template</strong>. The second and third counts include the grey cells.
      </p>

      <ul className="customers">
        {customers.map((customer) => (
          <li key={customer.id}>
            <h3>{customer.who}</h3>
            <p>{customer.where}</p>
            <div className="pair">
              <Grid customer={customer} side={customer.asis} label="As it is" />
              <Grid customer={customer} side={customer.patched} label="Patched" />
            </div>
          </li>
        ))}
      </ul>
      <div className="notes">
        <div>
          <h3>Where the good lists came from</h3>
          <p>
            The template does not say how Taskade stores a choice or a date. Eight of the ten agents found out by reading apps that strangers had exported to GitHub, and their lists were right. The other two never found one. Theirs are the empty columns and the refused import.
          </p>
        </div>
        <div>
          <h3>Why two apps opened anyway</h3>
          <p>
            The agents for the climbing gym and the coffee exporter gave their kits the shape of those exported apps. The template keeps the names in an exported kit, and there the app is called <code>default</code>.
          </p>
        </div>
        <div>
          <h3>Every run got cheaper</h3>
          <p>At list price the ten runs cost 7.68 dollars with the patched template and 11.46 without it. Each of the ten was cheaper with it.</p>
        </div>
      </div>
    </section>
  );
}

function Grid({ customer, side, label }: { customer: Customer; side: Side; label: string }) {
  const total = customer.rows * customer.columns.length;
  const shown = side.imports ? cellsOf(side) : 0;
  const rows = side.grid.length ? side.grid : Array.from({ length: customer.rows }, () => "0".repeat(customer.columns.length));
  const problem = !side.imports ? "Import refused" : side.blank.length ? `Empty: ${side.blank.join(", ")}` : "";
  const form = !side.imports || side.save === "saved" || side.save === "sent to an automation" ? "" : `Form: ${side.save}${side.lost.length ? ` (${side.lost.join(", ")})` : ""}`;
  return (
    <figure>
      <div className={`grid${side.imports ? "" : " refused"}`} role="img" aria-label={`${label}: ${shown} of ${total} cells can be read${side.imports && !side.opens ? " once the app's name is corrected" : ""}`} style={{ gridTemplateColumns: `repeat(${customer.columns.length}, 1fr)` }}>
        {rows.flatMap((row, y) => [...row].map((cell, x) => <i key={`${y}-${x}`} className={!side.imports || cell !== "1" ? "" : side.opens ? "on" : "held"} title={customer.columns[x]} />))}
      </div>
      <figcaption>
        {label}
        {side.imports && (side.opens ? <em>Opens</em> : <span>Does not open</span>)}
        {problem && <span>{problem}</span>}
        {form && <span>{form}</span>}
      </figcaption>
    </figure>
  );
}
