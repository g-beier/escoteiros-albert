import { upperCaseName } from "@geas/ui/lib/text";
import { StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  Band,
  Cell,
  LINE,
  PENDING_RED,
  ROW_HEIGHT,
  Row,
  SpacerRow,
  Table,
  TwoColumns,
} from "@/components/reports/blocks";
import { CONTENT_HEIGHT, MM, PAGE_BODY_HEIGHT, ReportDocument } from "@/components/reports/report-document";
import { BLANK_WITHOUT_ROWS, type Doc14, type Doc14Month, type Doc14Person } from "@/lib/associates/doc14";

// Doc 14a: meses em duas colunas, com nome na cor do ramo ou função e data curta.
// A lista "Sem promessa" começa em uma página própria.

const DATE = 17 * MM;
const NAME_FIT = 30;
const COLUMNS = [{ flex: 1 }, { width: DATE }];

const styles = StyleSheet.create({
  note: { fontSize: 9, marginBottom: 3 * MM, textAlign: "center" },
  joinedMonthColumn: { marginLeft: -LINE },
});

const monthRows = (month: Doc14Month) => month.people.length + 1;
type MonthPage = [Doc14Month[], Doc14Month[]];

function paginateMonths(months: Doc14Month[]): MonthPage[] {
  const remaining = [...months];
  const pages: MonthPage[] = [];
  while (remaining.length > 0) {
    const height = pages.length === 0 ? CONTENT_HEIGHT : PAGE_BODY_HEIGHT;
    const capacity = Math.floor((height - LINE) / ROW_HEIGHT);
    const total = remaining.reduce((sum, month) => sum + monthRows(month), 0);

    // Se os meses restantes couberem inteiros, escolha a divisão mais equilibrada.
    let used = 0;
    let cut = -1;
    let difference = Infinity;
    for (let i = 0; i < remaining.length && used <= capacity; i++) {
      used += monthRows(remaining[i]);
      if (used <= capacity && total - used <= capacity && Math.abs(total - 2 * used) < difference) {
        cut = i + 1;
        difference = Math.abs(total - 2 * used);
      }
    }
    if (cut >= 0) {
      pages.push([remaining.splice(0, cut), remaining.splice(0)]);
      break;
    }

    // Preencha as duas colunas da página antes de avançar. A continuação leva a faixa do mesmo mês.
    const fillColumn = () => {
      const column: Doc14Month[] = [];
      let free = capacity;
      while (free > 1 && remaining.length > 0) {
        const month = remaining[0];
        if (monthRows(month) <= free) {
          column.push(month);
          free -= monthRows(month);
          remaining.shift();
        } else {
          column.push({ ...month, people: month.people.slice(0, free - 1) });
          remaining[0] = { ...month, people: month.people.slice(free - 1) };
          break;
        }
      }
      return column;
    };
    pages.push([fillColumn(), fillColumn()]);
  }
  return pages;
}

function MonthGroup({ month }: { month: Doc14Month }) {
  return (
    <View wrap={false}>
      <Band>{month.label}</Band>
      {month.people.map((person) => (
        <Row key={person.id}>
          <Cell fill={person.color} fit={NAME_FIT} color={person.red ? PENDING_RED : undefined}>
            {upperCaseName(person.name)}
          </Cell>
          <Cell width={DATE}>{person.date}</Cell>
        </Row>
      ))}
    </View>
  );
}

function MonthColumn({ months, joined = false }: { months: Doc14Month[]; joined?: boolean }) {
  if (!months.length) return null;
  return (
    <View style={joined ? styles.joinedMonthColumn : undefined}>
      <Table>
        {months.map((month) => (
          <MonthGroup key={month.month} month={month} />
        ))}
      </Table>
    </View>
  );
}

function WithoutColumn({ people, rows, joined = false }: { people: Doc14Person[]; rows: number; joined?: boolean }) {
  return (
    <Table joined={joined}>
      {people.map((person) => (
        <Row key={person.id}>
          <Cell fill={person.color} fit={NAME_FIT} color={person.red ? PENDING_RED : undefined}>
            {upperCaseName(person.name)}
          </Cell>
          <Cell width={DATE} />
        </Row>
      ))}
      {Array.from({ length: rows - people.length }, (_, i) => (
        <SpacerRow key={i} columns={COLUMNS} />
      ))}
    </Table>
  );
}

export function Doc14Report({
  doc,
  title,
  footerName,
  issuedOn,
}: {
  doc: Doc14;
  title: string;
  footerName: string;
  issuedOn: string;
}) {
  const monthPages = paginateMonths(doc.months);
  const half = Math.ceil(doc.without.length / 2);
  const rows = Math.max(half, 1) + BLANK_WITHOUT_ROWS;
  return (
    <ReportDocument title={title} footerName={footerName} issuedOn={issuedOn}>
      {monthPages.length ? (
        monthPages.map(([left, right], index) => (
          <View key={index} break={index > 0}>
            <TwoColumns joined left={<MonthColumn months={left} />} right={<MonthColumn months={right} joined />} />
          </View>
        ))
      ) : (
        <Text style={styles.note}>Nenhuma data de promessa registrada.</Text>
      )}
      <View break>
        <Table>
          <Band>Associados a Conferir</Band>
        </Table>
        <Text style={[styles.note, { marginTop: 1 * MM, marginBottom: 1 * MM }]}>
          Associados ativos sem data de promessa registrada.
        </Text>
        <TwoColumns
          joined
          left={<WithoutColumn people={doc.without.slice(0, half)} rows={rows} />}
          right={<WithoutColumn people={doc.without.slice(half)} rows={rows} joined />}
        />
      </View>
    </ReportDocument>
  );
}
