import { createUniversalClient } from "@/lib/supabase/universal";
import { getCompanyIdFromUser, getUserIdFromUser } from "@/lib/supabase/auth";
import { formatDocument, maskPhone, stripMask, generateClientCode, generateSupplierCode } from "@/lib/utils";
import type { Client, TimelineEntry } from "@/types";

export interface CreateClientInput {
  name: string;
  cpfCnpj: string;
  type: Client["type"];
  kind?: Client["kind"];
  companyName: string;
  companyCnpj: string;
  segment: Client["segment"];
  city: string;
  state: string;
  address?: string;
  socialLinks?: Client["socialLinks"];
  nextInteractionAt?: string;
  decisorName: string;
  decisorRole: string;
  decisorPhone: string;
  decisorEmail: string;
  whatsapp?: string;
  email?: string;
  phone?: string;
  responsibleId?: string;
  status: Client["status"];
  origin: string;
  notes?: string;
}

function formatDecisor(decisor: Record<string, unknown>): Client["decisor"] {
  return {
    name: (decisor.name as string) ?? "",
    role: (decisor.role as string) ?? "",
    phone: maskPhone((decisor.phone as string) ?? ""),
    email: (decisor.email as string) ?? "",
  };
}

function formatContacts(contacts: Client["contacts"]): Client["contacts"] {
  return contacts.map((c) => ({
    ...c,
    value: c.type === "EMAIL" ? c.value : maskPhone(c.value),
  }));
}

function normalizeFollowUpDate(value?: string): string | null {
  if (!value) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00.000Z` : value;
}

function rowToClient(row: Record<string, unknown>): Client {
  return {
    id: row.id as string,
    code: row.code as string,
    name: row.name as string,
    cpfCnpj: formatDocument((row.cpf_cnpj as string) ?? ""),
    type: row.type as Client["type"],
    kind: (row.kind as Client["kind"]) ?? "CLIENTE",
    companyId: (row.company_id as string) ?? "",
    companyName: (row.company_name as string) ?? "",
    companyCnpj: formatDocument((row.company_cnpj as string) ?? ""),
    segment: (row.segment as Client["segment"]) ?? "Tecnologia",
    city: (row.city as string) ?? "",
    state: (row.state as string) ?? "",
    address: (row.address as string) ?? "",
    socialLinks: (row.social_links as Client["socialLinks"]) ?? {},
    decisor: formatDecisor((row.decisor as Record<string, unknown>) ?? {}),
    contacts: formatContacts((row.contacts as Client["contacts"]) ?? []),
    responsibleId: (row.responsible_id as string) ?? "",
    status: row.status as Client["status"],
    origin: (row.origin as string) ?? "",
    notes: (row.notes as string) ?? undefined,
    createdAt: row.created_at as string,
    lastContactAt: (row.last_contact_at as string) ?? "",
    nextInteractionAt: (row.next_interaction_at as string) ?? undefined,
  };
}

export class ClientRepository {
  async findAll(companyId?: string | null): Promise<Client[]> {
    const supabase = await createUniversalClient();
    const cid = companyId ?? await getCompanyIdFromUser();

    let query = supabase.from("clients").select("*");
    if (cid) {
      query = query.eq("company_id", cid);
    }
    const { data, error } = await query.order("created_at", { ascending: false });

    if (error || !data) return [];
    return data.map(rowToClient);
  }

  async findById(id: string): Promise<Client | null> {
    const supabase = await createUniversalClient();
    const { data, error } = await supabase
      .from("clients")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) return null;
    return rowToClient(data);
  }

  async findByCode(code: string): Promise<Client | null> {
    const supabase = await createUniversalClient();
    const companyId = await getCompanyIdFromUser();
    if (!companyId) return null;
    const { data, error } = await supabase
      .from("clients")
      .select("*")
      .eq("code", code)
      .eq("company_id", companyId)
      .single();

    if (error || !data) return null;
    return rowToClient(data);
  }

  async findAllCodes(companyId?: string | null): Promise<string[]> {
    const supabase = await createUniversalClient();
    const cid = companyId ?? await getCompanyIdFromUser();

    let query = supabase.from("clients").select("code");
    if (cid) {
      query = query.eq("company_id", cid);
    }
    const { data, error } = await query;

    if (error || !data) return [];
    return data.map((row: Record<string, unknown>) => row.code as string);
  }

  async findTimeline(clientId: string): Promise<TimelineEntry[]> {
    const supabase = await createUniversalClient();
    const { data, error } = await supabase
      .from("timelines")
      .select("*")
      .eq("client_id", clientId)
      .order("date", { ascending: false });

    if (error || !data) return [];
    return data.map((row: Record<string, unknown>) => ({
      id: row.id as string,
      date: row.date as string,
      title: row.title as string,
      description: (row.description as string) ?? undefined,
      type: row.type as TimelineEntry["type"],
    }));
  }

  private async nextCode(kind: Client["kind"], supabase: Awaited<ReturnType<typeof createUniversalClient>>, companyId: string) {
    const { data, error } = await supabase.from("clients").select("code").eq("company_id", companyId);
    if (error) throw error;
    const codes = ((data ?? []) as { code: string }[]).map((item) => item.code);
    return kind === "FORNECEDOR" ? generateSupplierCode(codes) : generateClientCode(codes);
  }

  private buildRow(input: CreateClientInput, companyId: string, responsibleId: string, id: string, code: string) {
    return {
      id,
      code,
      name: input.name,
      cpf_cnpj: stripMask(input.cpfCnpj),
      type: input.type,
      kind: input.kind ?? "CLIENTE",
      company_id: companyId,
      company_name: input.companyName,
      company_cnpj: stripMask(input.companyCnpj),
      segment: input.segment,
      city: input.city,
      state: input.state,
      address: input.address ?? "",
      social_links: input.socialLinks ?? {},
      decisor: {
        name: input.decisorName,
        role: input.decisorRole,
        phone: stripMask(input.decisorPhone),
        email: input.decisorEmail,
      },
      contacts: [
        input.whatsapp ? { type: "WHATSAPP", value: stripMask(input.whatsapp), primary: true } : null,
        input.email ? { type: "EMAIL", value: input.email } : null,
        input.phone ? { type: "TELEFONE", value: stripMask(input.phone) } : null,
      ].filter(Boolean),
      responsible_id: responsibleId || null,
      status: input.status,
      origin: input.origin,
      notes: input.notes ?? null,
      created_at: new Date().toISOString(),
      last_contact_at: new Date().toISOString(),
      next_interaction_at: normalizeFollowUpDate(input.nextInteractionAt),
    };
  }

  async create(input: CreateClientInput, companyId?: string | null): Promise<Client> {
    const supabase = await createUniversalClient();
    const cid = companyId ?? await getCompanyIdFromUser();
    if (!cid) throw new Error("Seu usuário não está vinculado a uma empresa. Peça ao administrador para revisar seu acesso.");
    const responsibleId = input.responsibleId || (await getUserIdFromUser()) || "";

    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const id = globalThis.crypto?.randomUUID?.() ?? `clt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      const nextCode = await this.nextCode(input.kind ?? "CLIENTE", supabase, cid);
      const row = this.buildRow(input, cid, responsibleId, id, nextCode);

      const { error: insertError } = await supabase.from("clients").insert(row);
      if (!insertError) {
        return {
          id,
          code: nextCode,
          name: input.name,
          cpfCnpj: input.cpfCnpj,
          type: input.type,
          kind: input.kind ?? "CLIENTE",
          companyId: cid,
          companyName: input.companyName,
          companyCnpj: input.companyCnpj,
          segment: input.segment,
          city: input.city,
          state: input.state,
          address: input.address ?? "",
          socialLinks: input.socialLinks ?? {},
          decisor: { name: input.decisorName, role: input.decisorRole, phone: input.decisorPhone, email: input.decisorEmail },
          contacts: row.contacts as Client["contacts"],
          responsibleId,
          status: input.status,
          origin: input.origin,
          notes: input.notes,
          createdAt: row.created_at,
          lastContactAt: row.last_contact_at,
          nextInteractionAt: input.nextInteractionAt,
        };
      }

      lastError = insertError;
      if (insertError.code !== "23505") throw insertError;
    }

    throw new Error(`Não foi possível reservar um código único para o cadastro: ${lastError?.message ?? "tente novamente"}`);
  }

  async createMany(inputs: CreateClientInput[], companyId?: string | null): Promise<Client[]> {
    const supabase = await createUniversalClient();
    const cid = companyId ?? await getCompanyIdFromUser();
    if (!cid) throw new Error("Seu usuário não está vinculado a uma empresa. Peça ao administrador para revisar seu acesso.");
    const defaultResponsibleId = (await getUserIdFromUser()) || "";
    const { data: existing, error: codesError } = await supabase.from("clients").select("code").eq("company_id", cid);
    if (codesError) throw codesError;

    const codes = ((existing ?? []) as { code: string }[]).map((item) => item.code);
    const rows = inputs.map((input) => {
      const kind = input.kind ?? "CLIENTE";
      const code = kind === "FORNECEDOR" ? generateSupplierCode(codes) : generateClientCode(codes);
      codes.push(code);
      const id = globalThis.crypto?.randomUUID?.() ?? `clt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      const responsibleId = input.responsibleId || defaultResponsibleId;
      return this.buildRow(input, cid, responsibleId, id, code);
    });

    const { data, error } = await supabase.from("clients").insert(rows).select();
    if (error?.code === "23505") {
      // Uma inclusão concorrente pode reservar um dos códigos após a consulta em lote.
      // Recrie em sequência para recalcular e reservar cada código individualmente.
      const imported: Client[] = [];
      for (const input of inputs) imported.push(await this.create(input, cid));
      return imported;
    }
    if (error) throw error;
    return (data ?? []).map(rowToClient);
  }

  async update(id: string, input: Partial<CreateClientInput>): Promise<Client> {
    const supabase = await createUniversalClient();
    const row: Record<string, unknown> = {};
    if (input.name !== undefined) row.name = input.name;
    if (input.cpfCnpj !== undefined) row.cpf_cnpj = stripMask(input.cpfCnpj);
    if (input.type !== undefined) row.type = input.type;
    if (input.companyName !== undefined) row.company_name = input.companyName;
    if (input.companyCnpj !== undefined) row.company_cnpj = stripMask(input.companyCnpj);
    if (input.segment !== undefined) row.segment = input.segment;
    if (input.city !== undefined) row.city = input.city;
    if (input.state !== undefined) row.state = input.state;
    if (input.address !== undefined) row.address = input.address;
    if (input.socialLinks !== undefined) row.social_links = input.socialLinks;
    if (input.nextInteractionAt !== undefined) row.next_interaction_at = normalizeFollowUpDate(input.nextInteractionAt);
    if (input.decisorName !== undefined || input.decisorRole !== undefined || input.decisorPhone !== undefined || input.decisorEmail !== undefined) {
      row.decisor = {
        name: input.decisorName ?? "",
        role: input.decisorRole ?? "",
        phone: stripMask(input.decisorPhone ?? ""),
        email: input.decisorEmail ?? "",
      };
    }
    if (input.responsibleId !== undefined) row.responsible_id = input.responsibleId;
    if (input.status !== undefined) row.status = input.status;
    if (input.origin !== undefined) row.origin = input.origin;
    if (input.notes !== undefined) row.notes = input.notes ?? null;

    const { data, error } = await supabase.from("clients").update(row).eq("id", id).select().single();
    if (error) throw error;
    return rowToClient(data);
  }

  async delete(id: string): Promise<void> {
    const supabase = await createUniversalClient();
    const { error } = await supabase.from("clients").delete().eq("id", id);
    if (error) throw error;
  }
}

export const clientRepository = new ClientRepository();
