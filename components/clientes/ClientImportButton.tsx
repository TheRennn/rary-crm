"use client";

import { useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { clientRepository } from "@/lib/repositories";
import { parseProspectSpreadsheet, type ProspectSpreadsheetRow } from "@/lib/prospect-spreadsheet";
import type { Client, ClientStatus } from "@/types";
import { IconPlus } from "@/components/icons";

interface ClientImportButtonProps {
  onImported: (clients: Client[]) => void;
}

export function ClientImportButton({ onImported }: ClientImportButtonProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ProspectSpreadsheetRow[]>([]);
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;
    setFile(nextFile);
    setRows([]);
    setError("");
    if (!nextFile) return;
    if (nextFile.size > 10 * 1024 * 1024) {
      setError("O arquivo é maior que 10 MB. Divida a planilha e tente novamente.");
      setFile(null);
      return;
    }
    try {
      const parsed = await parseProspectSpreadsheet(nextFile);
      if (parsed.length > 1000) throw new Error("A planilha contém mais de 1.000 linhas. Importe em partes menores.");
      setRows(parsed);
      if (!parsed.length) setError("Não encontrei linhas com nome de prospect para importar.");
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Não foi possível ler a planilha.");
    }
  }

  async function handleImport() {
    if (!rows.length || importing) return;
    const invalidCnpj = rows.findIndex((row) => row.cnpj && !isValidCnpj(row.cnpj.replace(/\D/g, "")));
    if (invalidCnpj >= 0) {
      setError(`CNPJ inválido na linha ${invalidCnpj + 2}. Corrija a planilha ou deixe o CNPJ em branco e importe novamente.`);
      return;
    }

    setImporting(true);
    setError("");
    try {
      const inputs = rows.map((row) => ({
        name: row.name,
        cpfCnpj: "",
        type: "PESSOA_JURIDICA" as const,
        kind: "CLIENTE" as const,
        companyName: row.companyName || row.name,
        companyCnpj: row.cnpj,
        segment: "Tecnologia" as Client["segment"],
        city: row.city,
        state: row.state,
        address: row.address,
        socialLinks: {
          instagram: row.instagram,
          linkedin: row.linkedin,
          facebook: row.facebook,
          website: row.website,
        },
        decisorName: "",
        decisorRole: "",
        decisorPhone: row.phone,
        decisorEmail: "",
        phone: row.phone,
        responsibleId: "",
        status: row.status as ClientStatus,
        origin: "PROSPECCAO",
        nextInteractionAt: row.nextFollowUp,
      }));
      const imported = await clientRepository.createMany(inputs);
      onImported(imported);
      toast({ title: "Importação concluída", message: `${imported.length} prospect(s) importado(s).`, variant: "success" });
      setOpen(false);
      setFile(null);
      setRows([]);
    } catch (importError) {
      const dbError = importError as { code?: string; message?: string };
      const detail = dbError?.message ?? "";
      const message = /address|social_links/i.test(detail) && /does not exist|schema cache/i.test(detail)
        ? "O banco ainda não recebeu a atualização de endereço e redes sociais. Avise o suporte para aplicar a migração."
        : dbError?.code === "23514"
          ? "Há um valor incompatível com as opções atuais do CRM. Confira o status da planilha."
          : dbError?.code === "42501"
            ? "Seu usuário não tem acesso à empresa para importar estes prospects."
            : detail || "Não foi possível importar os prospects. Confira os dados e tente novamente.";
      setError(message);
    } finally {
      setImporting(false);
    }
  }

  function close() {
    if (importing) return;
    setOpen(false);
    setError("");
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <IconPlus className="h-4 w-4" />
        Importar planilha
      </Button>
      <Modal
        open={open}
        onClose={close}
        title="Importar prospects"
        description="Importe Excel, CSV ou TSV. A leitura e o envio usam sua sessão de usuário."
        size="xl"
        footer={
          <>
            <Button variant="ghost" type="button" onClick={close} disabled={importing}>Cancelar</Button>
            <Button type="button" onClick={handleImport} loading={importing} disabled={!rows.length || importing}>
              Importar {rows.length || ""} prospect(s)
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="flex cursor-pointer flex-col gap-2 rounded-xl border border-dashed border-border bg-surface-2 p-5 text-sm text-muted hover:border-brand-400">
            <span className="font-medium text-foreground">Selecione sua planilha</span>
            <span>Até 10 MB. Cabeçalhos aceitos: Nome/Empresa, Telefone, Cidade, Endereço, Status, CNPJ, Instagram, LinkedIn, Site e Próximo follow-up.</span>
            <input type="file" accept=".xlsx,.csv,.tsv" onChange={handleFileChange} className="text-xs" />
          </label>
          {file && <p className="text-sm text-muted">Arquivo: <span className="font-medium text-foreground">{file.name}</span></p>}
          {error && <div role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</div>}
          {rows.length > 0 && (
            <>
              <p className="text-sm font-medium text-foreground">{rows.length} prospect(s) encontrados. Prévia dos primeiros 8:</p>
              <div className="max-h-72 overflow-auto rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-surface-2 text-muted">
                    <tr>{["Nome", "Telefone", "Cidade", "Endereço", "Status", "Retorno"].map((heading) => <th key={heading} className="px-3 py-2 font-medium">{heading}</th>)}</tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 8).map((row, index) => (
                      <tr key={`${row.name}-${index}`} className="border-t border-border text-foreground/90">
                        <td className="px-3 py-2">{row.name}</td><td className="px-3 py-2">{row.phone || "—"}</td><td className="px-3 py-2">{row.city || "—"}</td><td className="px-3 py-2">{row.address || "—"}</td><td className="px-3 py-2">{row.status}</td><td className="px-3 py-2">{row.nextFollowUp || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-2">Os registros serão associados à empresa e ao usuário da sua sessão.</p>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}

function isValidCnpj(value: string): boolean {
  if (!/^\d{14}$/.test(value) || /^([0-9])\1{13}$/.test(value)) return false;
  const digit = (base: string, weights: number[]) => {
    const sum = [...base].reduce((total, number, index) => total + Number(number) * weights[index], 0);
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  const first = digit(value.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = digit(value.slice(0, 12) + first, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return first === Number(value[12]) && second === Number(value[13]);
}
