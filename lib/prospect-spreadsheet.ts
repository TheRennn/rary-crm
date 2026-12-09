export interface ProspectSpreadsheetRow {
  name: string;
  companyName: string;
  phone: string;
  city: string;
  state: string;
  address: string;
  status: string;
  cnpj: string;
  instagram: string;
  linkedin: string;
  facebook: string;
  website: string;
  nextFollowUp: string;
}

const aliases: Record<keyof ProspectSpreadsheetRow, string[]> = {
  name: ["nome", "cliente", "prospect", "prospecto", "contato", "razao social", "nome do cliente", "nome da empresa", "nome fantasia"],
  companyName: ["empresa", "nome fantasia", "razao social", "nome da empresa"],
  phone: ["telefone", "celular", "whatsapp", "fone", "phone", "contato telefone"],
  city: ["cidade", "municipio", "city"],
  state: ["estado", "uf", "state"],
  address: ["endereco", "logradouro", "address"],
  status: ["status", "situacao", "etapa", "fase"],
  cnpj: ["cnpj", "cpf cnpj", "documento"],
  instagram: ["instagram", "insta", "instagram da empresa"],
  linkedin: ["linkedin", "linkedin da empresa"],
  facebook: ["facebook", "facebook da empresa"],
  website: ["site", "website", "url", "pagina da empresa"],
  nextFollowUp: ["proximo follow up", "proxima interacao", "proximo retorno", "data retorno", "retornar em", "data do follow up", "follow up"],
};

function normalizeHeader(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function parseCsv(text: string): string[][] {
  const headerLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiterCounts = new Map([[",", 0], [";", 0], ["\t", 0]]);
  let inHeaderQuote = false;
  for (const char of headerLine) {
    if (char === '"') inHeaderQuote = !inHeaderQuote;
    else if (!inHeaderQuote && delimiterCounts.has(char)) delimiterCounts.set(char, (delimiterCounts.get(char) ?? 0) + 1);
  }
  const delimiter = [...delimiterCounts].sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = !quoted;
    } else if (!quoted && char === delimiter) {
      row.push(cell.trim()); cell = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell.trim()); cell = "";
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

interface ZipEntry { name: string; method: number; size: number; compressedSize: number; localOffset: number }

async function readZipEntries(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("O arquivo Excel está danificado ou em formato inválido.");
  const count = view.getUint16(end + 10, true);
  let cursor = view.getUint32(end + 16, true);
  const entries: ZipEntry[] = [];
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("Não foi possível ler a estrutura da planilha Excel.");
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const size = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const name = new TextDecoder().decode(bytes.slice(cursor + 46, cursor + 46 + nameLength));
    const localOffset = view.getUint32(cursor + 42, true);
    entries.push({ name, method, size, compressedSize, localOffset });
    cursor += 46 + nameLength + extraLength + commentLength;
  }

  const files = new Map<string, string>();
  for (const entry of entries) {
    if (!entry.name.endsWith(".xml") || entry.size > 8_000_000) continue;
    const nameLength = view.getUint16(entry.localOffset + 26, true);
    const extraLength = view.getUint16(entry.localOffset + 28, true);
    const start = entry.localOffset + 30 + nameLength + extraLength;
    const compressed = bytes.slice(start, start + entry.compressedSize);
    let content: Uint8Array;
    if (entry.method === 0) content = compressed;
    else if (entry.method === 8) {
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      content = new Uint8Array(await new Response(stream).arrayBuffer());
    } else continue;
    files.set(entry.name, new TextDecoder().decode(content));
  }
  return files;
}

function xml(text: string): Document {
  const result = new DOMParser().parseFromString(text, "application/xml");
  if (result.querySelector("parsererror")) throw new Error("Não foi possível interpretar a planilha Excel.");
  return result;
}

function resolveSheetPath(target: string): string {
  const parts = (target.startsWith("/") ? target.slice(1) : `xl/${target}`).split("/");
  const resolved: string[] = [];
  for (const part of parts) {
    if (part === "..") resolved.pop();
    else if (part && part !== ".") resolved.push(part);
  }
  return resolved.join("/");
}

async function parseXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const files = await readZipEntries(buffer);
  const workbookRaw = files.get("xl/workbook.xml");
  const relsRaw = files.get("xl/_rels/workbook.xml.rels");
  const sheetRaw = files.get("xl/worksheets/sheet1.xml");
  if (!workbookRaw || !sheetRaw) throw new Error("A planilha não contém uma aba legível.");

  let sheetPath = "xl/worksheets/sheet1.xml";
  if (relsRaw) {
    const workbook = xml(workbookRaw);
    const firstSheet = workbook.getElementsByTagName("sheet")[0];
    const relationshipId = firstSheet?.getAttribute("r:id");
    const rels = xml(relsRaw);
    const relationship = [...rels.getElementsByTagName("Relationship")].find((item) => item.getAttribute("Id") === relationshipId);
    if (relationship?.getAttribute("Target")) sheetPath = resolveSheetPath(relationship.getAttribute("Target")!);
  }

  const sheetXml = files.get(sheetPath);
  if (!sheetXml) throw new Error("Não foi possível abrir a primeira aba da planilha.");
  const sharedRaw = files.get("xl/sharedStrings.xml");
  const sharedStrings = sharedRaw
    ? [...xml(sharedRaw).getElementsByTagName("si")].map((item) => item.textContent ?? "")
    : [];
  const rows: string[][] = [];
  for (const rowNode of [...xml(sheetXml).getElementsByTagName("row")]) {
    const row: string[] = [];
    for (const cell of [...rowNode.getElementsByTagName("c")]) {
      const reference = cell.getAttribute("r") ?? "A1";
      const letters = reference.match(/^[A-Z]+/)?.[0] ?? "A";
      const column = [...letters].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;
      const value = cell.getElementsByTagName("v")[0]?.textContent ?? cell.getElementsByTagName("t")[0]?.textContent ?? "";
      const type = cell.getAttribute("t");
      row[column] = type === "s" ? (sharedStrings[Number(value)] ?? "") : value;
    }
    rows.push(row);
  }
  return rows;
}

function parseDate(value: string): string {
  const input = value.trim();
  if (!input) return "";
  if (/^\d+(\.\d+)?$/.test(input)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Number(input) * 86_400_000);
    return date.toISOString().slice(0, 10);
  }
  const br = input.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  if (br) return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  const iso = input.match(/^(\d{4}-\d{2}-\d{2})/);
  return iso?.[1] ?? "";
}

export function normalizeProspectStatus(value: string): string {
  const key = normalizeHeader(value).replace(/ /g, "_");
  const values: Record<string, string> = {
    novo: "NOVO", prospecto: "NOVO", prospect: "NOVO", lead: "NOVO",
    em_negociacao: "EM_NEGOCIACAO", negociacao: "EM_NEGOCIACAO", em_andamento: "EM_NEGOCIACAO",
    cliente_ativo: "CLIENTE_ATIVO", ativo: "CLIENTE_ATIVO", convertido: "CLIENTE_ATIVO",
    inativo: "INATIVO", perdido: "PERDIDO", desqualificado: "PERDIDO",
  };
  return values[key] ?? "NOVO";
}

export async function parseProspectSpreadsheet(file: File): Promise<ProspectSpreadsheetRow[]> {
  const extension = file.name.split(".").pop()?.toLowerCase();
  let grid: string[][];
  if (extension === "csv" || extension === "tsv") grid = parseCsv(await file.text().then((value) => value.replace(/^\uFEFF/, "")));
  else if (extension === "xlsx") grid = await parseXlsx(await file.arrayBuffer());
  else throw new Error("Formato não suportado. Envie um arquivo .xlsx, .csv ou .tsv.");

  if (grid.length < 2) throw new Error("A planilha precisa ter uma linha de cabeçalho e ao menos um prospect.");
  const headers = grid[0].map(normalizeHeader);
  const indexes = Object.fromEntries((Object.keys(aliases) as (keyof ProspectSpreadsheetRow)[]).map((field) => [
    field,
    headers.findIndex((header) => aliases[field].some((alias) => normalizeHeader(alias) === header)),
  ])) as Record<keyof ProspectSpreadsheetRow, number>;
  if (indexes.name < 0) throw new Error("Não encontrei a coluna do nome. Use um cabeçalho como Nome, Prospecto ou Empresa.");

  return grid.slice(1).map((row) => {
    const value = (field: keyof ProspectSpreadsheetRow) => indexes[field] >= 0 ? String(row[indexes[field]] ?? "").trim() : "";
    return {
      name: value("name"),
      companyName: value("companyName"),
      phone: value("phone"),
      city: value("city"),
      state: value("state").toUpperCase(),
      address: value("address"),
      status: normalizeProspectStatus(value("status")),
      cnpj: value("cnpj"),
      instagram: value("instagram"),
      linkedin: value("linkedin"),
      facebook: value("facebook"),
      website: value("website"),
      nextFollowUp: parseDate(value("nextFollowUp")),
    };
  }).filter((row) => row.name);
}
