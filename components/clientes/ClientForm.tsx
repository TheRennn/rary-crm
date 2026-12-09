"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MaskedInput } from "@/components/ui/MaskedInput";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { clientRepository } from "@/lib/repositories";
import { clientService } from "@/lib/services";
import { CLIENT_STATUS_LABELS, COUNTRY_OPTIONS, UF_LIST } from "@/lib/constants";
import type { Client, ClientStatus, Segment } from "@/types";
import {
  IconArrowLeft,
  IconUser,
  IconBuilding,
  IconUsers,
  IconPhone,
  IconGlobe,
  IconLayers,
  IconTrendingUp,
  IconTarget,
  IconAlertCircle,
} from "@/components/icons";

export interface ClientFormProps {
  currentUserId?: string;
  editClient?: Client | null;
  initialKind?: "CLIENTE" | "FORNECEDOR";
}

const typeOptions = [
  { value: "PESSOA_FISICA", label: "Pessoa física" },
  { value: "PESSOA_JURIDICA", label: "Pessoa jurídica" },
];

const kindOptions = [
  { value: "CLIENTE", label: "Cliente" },
  { value: "FORNECEDOR", label: "Fornecedor" },
];

const segmentOptions = [
  {
    label: "Tecnologia & Digital",
    options: [
      { value: "Tecnologia", label: "Tecnologia" },
      { value: "E-commerce", label: "E-commerce" },
      { value: "Comunicação e Marketing", label: "Comunicação e Marketing" },
      { value: "Telecomunicações", label: "Telecomunicações" },
    ],
  },
  {
    label: "Indústria & Produção",
    options: [
      { value: "Indústria", label: "Indústria" },
      { value: "Construção Civil", label: "Construção Civil" },
      { value: "Metalurgia", label: "Metalurgia" },
      { value: "Automotivo", label: "Automotivo" },
      { value: "Energia", label: "Energia" },
      { value: "Engenharia", label: "Engenharia" },
    ],
  },
  {
    label: "Serviços & Consultoria",
    options: [
      { value: "Serviços", label: "Serviços" },
      { value: "Consultoria", label: "Consultoria" },
      { value: "Jurídico", label: "Jurídico" },
      { value: "Financeiro", label: "Financeiro" },
      { value: "Segurança", label: "Segurança" },
      { value: "Manutenção", label: "Manutenção" },
    ],
  },
  {
    label: "Comércio & Varejo",
    options: [
      { value: "Varejo", label: "Varejo" },
      { value: "Alimentação", label: "Alimentação" },
      { value: "Restaurante e Lanchonete", label: "Restaurante e Lanchonete" },
      { value: "Beleza e Estética", label: "Beleza e Estética" },
      { value: "Pet", label: "Pet" },
      { value: "Mobiliário", label: "Mobiliário" },
    ],
  },
  {
    label: "Outros",
    options: [
      { value: "Saúde", label: "Saúde" },
      { value: "Educação", label: "Educação" },
      { value: "Logística", label: "Logística" },
      { value: "Transporte", label: "Transporte" },
      { value: "Agronegócio", label: "Agronegócio" },
      { value: "Imobiliário", label: "Imobiliário" },
      { value: "Farmacêutico", label: "Farmacêutico" },
      { value: "Turismo", label: "Turismo" },
      { value: "NENHUM", label: "Nenhuma das seguintes" },
    ],
  },
];

const originOptions = [
  {
    label: "Digital",
    options: [
      { value: "GOOGLE", label: "Google / SEO" },
      { value: "INSTAGRAM", label: "Instagram" },
      { value: "FACEBOOK", label: "Facebook" },
      { value: "LINKEDIN", label: "LinkedIn" },
      { value: "SITE", label: "Site próprio" },
      { value: "OUTBOUND", label: "Outbound / Ads" },
    ],
  },
  {
    label: "Presencial & Relacionamento",
    options: [
      { value: "INDICACAO", label: "Indicação" },
      { value: "FEIRA", label: "Feira / Evento" },
      { value: "PROSPECCAO", label: "Prospecção ativa" },
      { value: "PARCERIA", label: "Parceria" },
      { value: "MIDIA", label: "Mídia / Publicidade" },
    ],
  },
  {
    label: "Outros",
    options: [
      { value: "WHATSAPP", label: "WhatsApp" },
      { value: "NENHUM", label: "Nenhuma das seguintes" },
    ],
  },
];

const statusOptions = [
  {
    label: "Status",
    options: (Object.keys(CLIENT_STATUS_LABELS) as ClientStatus[]).map((status) => ({
      value: status,
      label: CLIENT_STATUS_LABELS[status],
    })),
  },
];

const ufOptions = UF_LIST.map((uf) => ({ value: uf, label: uf }));
const countryOptions = COUNTRY_OPTIONS.map((c) => ({ value: c.value, label: c.label }));

export default function ClientForm({ currentUserId, editClient, initialKind }: ClientFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const isEditing = !!editClient;
  const [code, setCode] = useState(editClient?.code ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [nome, setNome] = useState(editClient?.name ?? "");
  const [doc, setDoc] = useState(editClient?.cpfCnpj ?? "");
  const [tipo, setTipo] = useState<string>(editClient?.type ?? "PESSOA_FISICA");
  const [kind, setKind] = useState(editClient?.kind ?? initialKind ?? "CLIENTE");
  const [empresaNome, setEmpresaNome] = useState(editClient?.companyName ?? "");
  const [empresaCnpj, setEmpresaCnpj] = useState(editClient?.companyCnpj ?? "");
  const [segmento, setSegmento] = useState<string>(editClient?.segment ?? "");
  const [cidade, setCidade] = useState(editClient?.city ?? "");
  const [uf, setUf] = useState(editClient?.state ?? "");
  const [endereco, setEndereco] = useState(editClient?.address ?? "");
  const [instagram, setInstagram] = useState(editClient?.socialLinks?.instagram ?? "");
  const [linkedin, setLinkedin] = useState(editClient?.socialLinks?.linkedin ?? "");
  const [facebook, setFacebook] = useState(editClient?.socialLinks?.facebook ?? "");
  const [website, setWebsite] = useState(editClient?.socialLinks?.website ?? "");
  const [proximoFollowUp, setProximoFollowUp] = useState(editClient?.nextInteractionAt?.slice(0, 10) ?? "");
  const [decisorNome, setDecisorNome] = useState(editClient?.decisor.name ?? "");
  const [decisorCargo, setDecisorCargo] = useState(editClient?.decisor.role ?? "");
  const [decisorTelefone, setDecisorTelefone] = useState(editClient?.decisor.phone ?? "");
  const [decisorEmail, setDecisorEmail] = useState(editClient?.decisor.email ?? "");
  const [whatsapp, setWhatsapp] = useState(editClient?.contacts.find((contact) => contact.type === "WHATSAPP")?.value ?? "");
  const [contatoEmail, setContatoEmail] = useState(editClient?.contacts.find((contact) => contact.type === "EMAIL")?.value ?? "");
  const [contatoTelefone, setContatoTelefone] = useState(editClient?.contacts.find((contact) => contact.type === "TELEFONE")?.value ?? "");
  const [responsavel, setResponsavel] = useState(editClient?.responsibleId ?? "");
  const [status, setStatus] = useState<string>(editClient?.status ?? "NOVO");
  const [origem, setOrigem] = useState(editClient?.origin ?? "");
  const [pais, setPais] = useState("BR");
  const [obs, setObs] = useState(editClient?.notes ?? "");

  useEffect(() => {
    if (editClient) return;

    let cancelled = false;
    clientService.getNextCode(kind).then((nextCode) => {
      if (!cancelled) setCode(nextCode);
    });

    return () => {
      cancelled = true;
    };
  }, [editClient, kind]);

  const responsavelOptions = currentUserId
    ? [{ value: currentUserId, label: "Eu mesmo" }]
    : [];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError("");
    const cnpj = empresaCnpj.replace(/\D/g, "");
    if (cnpj && !isValidCnpj(cnpj)) {
      setSaveError("CNPJ inválido. Confira os 14 dígitos ou deixe o campo vazio para preencher depois.");
      return;
    }
    const documentDigits = doc.replace(/\D/g, "");
    if ((tipo === "PESSOA_JURIDICA" && documentDigits.length > 0 || documentDigits.length === 14) && !isValidCnpj(documentDigits)) {
      setSaveError("O CNPJ informado no campo CPF/CNPJ é inválido. Confira os 14 dígitos ou deixe o campo vazio.");
      return;
    }
    setSubmitting(true);

    try {
      const clientData = {
        name: nome,
        cpfCnpj: doc,
        type: (tipo || "PESSOA_FISICA") as "PESSOA_FISICA" | "PESSOA_JURIDICA",
        kind: (kind || "CLIENTE") as "CLIENTE" | "FORNECEDOR",
        companyName: empresaNome,
        companyCnpj: empresaCnpj,
        segment: (segmento || "Tecnologia") as Segment,
        city: cidade,
        state: uf,
        address: endereco,
        socialLinks: {
          instagram,
          linkedin,
          facebook,
          website,
        },
        nextInteractionAt: proximoFollowUp || undefined,
        decisorName: decisorNome,
        decisorRole: decisorCargo,
        decisorPhone: decisorTelefone,
        decisorEmail: decisorEmail,
        whatsapp: whatsapp,
        email: contatoEmail,
        phone: contatoTelefone,
        responsibleId: responsavel || currentUserId || "",
        status: (status || "NOVO") as ClientStatus,
        origin: origem,
        notes: obs || undefined,
      };

      if (isEditing) {
        const updated = await clientService.update(editClient.id, clientData);
        toast({
          title: kind === "FORNECEDOR" ? "Fornecedor atualizado" : "Cliente atualizado",
          message: `${updated.code} — ${updated.name} atualizado com sucesso.`,
          variant: "success",
        });
        router.push(`/clientes/${editClient.id}`);
      } else {
        const client = await clientRepository.create(clientData);
        toast({
          title: kind === "FORNECEDOR" ? "Fornecedor cadastrado" : "Cliente cadastrado",
          message: `${client.code} — ${client.name} criado com sucesso.`,
          variant: "success",
        });
        router.push("/clientes");
      }
      router.refresh();
    } catch (error) {
      const message = getClientSaveError(error);
      setSaveError(message);
      toast({
        title: "Erro ao salvar",
        message,
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8">
      {saveError && (
        <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {saveError}
        </div>
      )}
      <PageHeader
        title={isEditing ? (kind === "FORNECEDOR" ? "Editar fornecedor" : "Editar cliente") : (kind === "FORNECEDOR" ? "Novo fornecedor" : "Novo cliente")}
        description={isEditing ? `${editClient.code} — ${editClient.name}` : `Código gerado automaticamente: ${code || "..."}`}
        actions={
          <>
            <Link href={isEditing ? `/clientes/${editClient.id}` : "/clientes"}>
              <Button variant="outline">Cancelar</Button>
            </Link>
            <Button type="submit" loading={submitting}>
              {isEditing ? "Salvar alterações" : (kind === "FORNECEDOR" ? "Salvar fornecedor" : "Salvar cliente")}
            </Button>
          </>
        }
      />

      {/* Identificação */}
      <Card>
        <CardHeader
          title="Identificação"
          description={kind === "FORNECEDOR" ? "Dados principais do fornecedor" : "Dados principais do cliente"}
          action={<IconUser className="h-5 w-5 text-muted-2" />}
        />
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              id="cliente-codigo"
              label="Código do cliente"
              value={code}
              readOnly
              className="opacity-80"
              hint="Gerado automaticamente"
            />
            <Input
              id="cliente-nome"
              label={kind === "FORNECEDOR" ? "Nome do fornecedor" : "Nome do cliente"}
              placeholder="Nome completo ou razão social"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
            />
            <MaskedInput
              id="cliente-doc"
              label="CPF/CNPJ"
              placeholder="000.000.000-00"
              mask="cpfCnpj"
              value={doc}
              onChange={setDoc}
              hint="Opcional na prospecção"
            />
            <Select
              id="cliente-tipo"
              label="Tipo de cliente"
              options={typeOptions}
              placeholder="Selecione o tipo"
              icon={<IconLayers className="h-4 w-4" />}
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
            />
            <Select
              id="cliente-kind"
              label="Cadastro como"
              options={kindOptions}
              placeholder="Selecione"
              value={kind}
              onChange={(e) => {
                if (e.target.value === "CLIENTE" || e.target.value === "FORNECEDOR") {
                  setKind(e.target.value);
                }
              }}
              required
            />
          </div>
        </CardContent>
      </Card>

      {/* Empresa */}
      <Card>
        <CardHeader
          title="Empresa"
          description={tipo === "PESSOA_FISICA" ? "Dados da empresa do cliente (opcional para pessoa física)" : "Dados da empresa do cliente"}
          action={<IconBuilding className="h-5 w-5 text-muted-2" />}
        />
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              id="empresa-nome"
              label="Nome da empresa"
              placeholder="Razão social ou nome fantasia"
              value={empresaNome}
              onChange={(e) => setEmpresaNome(e.target.value)}
            />
            <MaskedInput
              id="empresa-cnpj"
              label="CNPJ da empresa"
              placeholder="00.000.000/0001-00"
              mask="cnpj"
              value={empresaCnpj}
              onChange={setEmpresaCnpj}
              hint="Opcional. Você pode preencher depois."
            />
            <Select
              id="empresa-segmento"
              label="Segmento"
              options={segmentOptions}
              placeholder="Selecione o segmento"
              icon={<IconLayers className="h-4 w-4" />}
              value={segmento}
              onChange={(e) => setSegmento(e.target.value)}
            />
            <Input
              id="empresa-cidade"
              label="Cidade"
              placeholder="São Paulo"
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
            />
            <Select
              id="empresa-uf"
              label="Estado"
              options={ufOptions}
              placeholder="UF"
              icon={<IconGlobe className="h-4 w-4" />}
              value={uf}
              onChange={(e) => setUf(e.target.value)}
            />
            <Input
              id="empresa-endereco"
              label="Endereço"
              placeholder="Rua, número, bairro"
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Decisor */}
      <Card>
        <CardHeader
          title="Decisor"
          description={tipo === "PESSOA_FISICA" ? "Pessoa responsável pelas decisões (opcional para pessoa física)" : "Pessoa responsável pelas decisões"}
          action={<IconTarget className="h-5 w-5 text-muted-2" />}
        />
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              id="decisor-nome"
              label="Nome do decisor"
              placeholder="Nome completo"
              value={decisorNome}
              onChange={(e) => setDecisorNome(e.target.value)}
            />
            <Input
              id="decisor-cargo"
              label="Cargo"
              placeholder="CEO, Diretor, Gerente..."
              value={decisorCargo}
              onChange={(e) => setDecisorCargo(e.target.value)}
            />
            <MaskedInput
              id="decisor-telefone"
              label="Telefone"
              placeholder="(11) 90000-0000"
              mask="phone"
              value={decisorTelefone}
              onChange={setDecisorTelefone}
            />
            <Input
              id="decisor-email"
              label="E-mail"
              type="email"
              placeholder="decisor@empresa.com"
              value={decisorEmail}
              onChange={(e) => setDecisorEmail(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Contato */}
      <Card>
        <CardHeader
          title="Contato"
          description="Canais de comunicação"
          action={<IconPhone className="h-5 w-5 text-muted-2" />}
        />
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <MaskedInput
              id="contato-whatsapp"
              label="WhatsApp"
              placeholder="(11) 90000-0000"
              mask="phone"
              value={whatsapp}
              onChange={setWhatsapp}
            />
            <Input
              id="contato-email"
              label="E-mail"
              type="email"
              placeholder="contato@empresa.com"
              value={contatoEmail}
              onChange={(e) => setContatoEmail(e.target.value)}
            />
            <MaskedInput
              id="contato-telefone"
              label="Telefone"
              placeholder="(11) 3000-0000"
              mask="phone"
              value={contatoTelefone}
              onChange={setContatoTelefone}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Redes sociais e retorno"
          description="Salve os perfis do prospect e programe quando retomar o contato."
          action={<IconGlobe className="h-5 w-5 text-muted-2" />}
        />
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input id="cliente-instagram" label="Instagram" placeholder="@perfil ou link" value={instagram} onChange={(e) => setInstagram(e.target.value)} />
            <Input id="cliente-linkedin" label="LinkedIn" placeholder="Link do perfil ou empresa" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} />
            <Input id="cliente-facebook" label="Facebook" placeholder="Link da página" value={facebook} onChange={(e) => setFacebook(e.target.value)} />
            <Input id="cliente-site" label="Site" placeholder="https://empresa.com.br" value={website} onChange={(e) => setWebsite(e.target.value)} />
            <Input
              id="cliente-proximo-follow-up"
              label="Próximo follow-up"
              type="date"
              value={proximoFollowUp}
              onChange={(e) => setProximoFollowUp(e.target.value)}
              hint="Data para retornar o contato"
            />
          </div>
        </CardContent>
      </Card>

      {/* Comercial */}
      <Card>
        <CardHeader
          title="Comercial"
          description="Configuração comercial do cliente"
          action={<IconTrendingUp className="h-5 w-5 text-muted-2" />}
        />
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              id="comercial-responsavel"
              label="Responsável"
              options={responsavelOptions}
              placeholder={
                responsavelOptions.length === 0
                  ? "Nenhum usuário disponível"
                  : "Selecione o responsável"
              }
              emptyMessage="Cadastre um usuário primeiro"
              icon={<IconUsers className="h-4 w-4" />}
              value={responsavel}
              onChange={(e) => setResponsavel(e.target.value)}
            />
            <Select
              id="comercial-status"
              label="Status"
              options={statusOptions}
              placeholder="Selecione o status"
              icon={<IconAlertCircle className="h-4 w-4" />}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              required
            />
            <Select
              id="comercial-origem"
              label="Origem"
              options={originOptions}
              placeholder="Como chegou?"
              icon={<IconGlobe className="h-4 w-4" />}
              value={origem}
              onChange={(e) => setOrigem(e.target.value)}
            />
            <Select
              id="comercial-pais"
              label="País"
              options={countryOptions}
              icon={<IconGlobe className="h-4 w-4" />}
              value={pais}
              onChange={(e) => setPais(e.target.value)}
            />
          </div>
          <Textarea
            id="comercial-obs"
            label="Observações"
            placeholder="Notas, contexto, próximos passos..."
            className="mt-4"
            rows={3}
            value={obs}
            onChange={(e) => setObs(e.target.value)}
          />
        </CardContent>
      </Card>

      <div className="flex items-center gap-3 border-t border-border pt-6">
        <Link href={isEditing ? `/clientes/${editClient.id}` : "/clientes"}>
          <Button variant="ghost">
            <IconArrowLeft className="h-4 w-4" />
            {isEditing ? (kind === "FORNECEDOR" ? "Voltar para fornecedor" : "Voltar para cliente") : (kind === "FORNECEDOR" ? "Voltar para fornecedores" : "Voltar para clientes")}
          </Button>
        </Link>
        <Button type="submit" size="lg" loading={submitting} className="ml-auto">
          {isEditing ? "Salvar alterações" : (kind === "FORNECEDOR" ? "Salvar fornecedor" : "Salvar cliente")}
        </Button>
      </div>
    </form>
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

function getClientSaveError(error: unknown): string {
  const dbError = error as { code?: string; message?: string; details?: string; hint?: string };
  const detail = [dbError?.message, dbError?.details, dbError?.hint].filter(Boolean).join(" ");
  const column = detail.match(/column [\"']?([a-z_]+)[\"']?/i)?.[1];
  if (/cnpj/i.test(detail)) return "O CNPJ informado é inválido ou já está cadastrado. Confira o número ou deixe em branco.";
  if (dbError?.code === "23505") return "Já existe um cadastro com esse código ou documento. Atualize a página e tente novamente.";
  if (dbError?.code === "23502") return `O banco exige o campo ${column ? `“${column}”` : "indicado"}. Preencha-o ou fale com o suporte.`;
  if (dbError?.code === "23514") return `Um campo contém um valor não aceito${column ? ` (${column})` : ""}. Confira o status e os dados do cadastro.`;
  if (dbError?.code === "42501") return "Seu usuário não tem acesso à empresa para salvar este cadastro. Peça ao administrador para revisar seu vínculo.";
  if (/address|social_links/i.test(detail) && /does not exist|schema cache/i.test(detail)) return "A atualização do banco para endereço e redes sociais ainda não foi aplicada. Tente novamente em alguns minutos.";
  return detail ? `Não foi possível salvar: ${detail}` : "Não foi possível salvar. Confira os campos e tente novamente.";
}
