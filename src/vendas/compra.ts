// Serviço de compra (P03.2), usado pela vitrine e pela API de parceiros.
//
// R07 sob concorrência: a transação trava a linha do evento (SELECT ... FOR UPDATE)
// antes de contar as vagas. Duas compras do mesmo evento nunca contam ao mesmo
// tempo; a segunda espera a primeira terminar e já vê o ingresso que ela criou.
import { travarEvento } from "../eventos/repositorio.js";
import { estaAVenda } from "../eventos/tipos.js";
import { emTransacao, type Db } from "../shared/db.js";
import { novoCodigo } from "./codigo.js";
import { CARTAO_VALIDO, type GatewaySimulado } from "./gateway.js";
import { contarVagasOcupadas, inserirIngresso } from "./repositorio.js";
import type { Canal, Ingresso } from "./tipos.js";

export interface PedidoDeCompra {
  eventoId: string;
  canal: Canal;
  compradorId: string | null;
  compradorEmail: string;
  cartao: string;
}

export type ResultadoDaCompra =
  | { ok: true; ingresso: Ingresso }
  | { ok: false; motivo: "cartao_invalido" | "evento_indisponivel" | "esgotado" };

class CompraRecusada extends Error {
  constructor(readonly motivo: "evento_indisponivel" | "esgotado") {
    super(motivo);
  }
}

export async function comprarIngresso(db: Db, gateway: GatewaySimulado, pedido: PedidoDeCompra): Promise<ResultadoDaCompra> {
  if (!CARTAO_VALIDO.test(pedido.cartao)) return { ok: false, motivo: "cartao_invalido" };
  try {
    const ingresso = await emTransacao(db, async (tx) => {
      const evento = await travarEvento(tx, pedido.eventoId);
      if (!evento || !estaAVenda(evento)) throw new CompraRecusada("evento_indisponivel");
      if ((await contarVagasOcupadas(tx, evento.id)) >= evento.lotacao) throw new CompraRecusada("esgotado");

      let criado: Ingresso | null = null;
      for (let tentativa = 0; !criado && tentativa < 5; tentativa++) {
        criado = await inserirIngresso(tx, {
          eventoId: evento.id,
          codigo: novoCodigo(),
          precoCentavos: evento.precoCentavos, // R03: o preço vigente no momento da compra
          canal: pedido.canal,
          compradorId: pedido.compradorId,
          compradorEmail: pedido.compradorEmail,
          finalDoCartao: pedido.cartao.slice(-4),
        });
      }
      if (!criado) throw new Error("não foi possível gerar um código de ingresso único");
      await gateway.solicitarCobranca(tx, criado.id, pedido.cartao);
      return criado;
    });
    return { ok: true, ingresso };
  } catch (erro) {
    if (erro instanceof CompraRecusada) return { ok: false, motivo: erro.motivo };
    throw erro;
  }
}
