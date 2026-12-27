// Dados de desenvolvimento: npm run seed (--limpar substitui o que já existe).
// Nunca importar em server/src nem em desktop/: os dados não podem ir para o programa instalado.
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDatabase, type Db } from '../src/db/client.ts'
import { runMigrations } from '../src/db/migrate.ts'
import {
  customers,
  expenses,
  orderItems,
  orders,
  productionScheduleParts,
  productionSchedules,
  productParts,
  products,
  serviceOrderItems,
  serviceOrders,
} from '../src/db/schema.ts'
import { toCents } from '../src/lib/money.ts'
import { orderTotalCents } from '../src/modules/orders/orders.rules.ts'
import { scheduleParts } from '../src/modules/production/production.rules.ts'
import { ExpenseCategory, OrderStatus, ProductionStatus } from '../../shared/src/enums.ts'

const devDatabase = fileURLToPath(new URL('../data/dev.db', import.meta.url))
const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url))

/** Na ordem em que podem ser apagadas: filhos antes dos pais. */
const tables = [
  serviceOrderItems,
  serviceOrders,
  productionScheduleParts,
  productionSchedules,
  productParts,
  orderItems,
  orders,
  products,
  expenses,
  customers,
]

// nome, e-mail, telefone, endereço, meses desde o cadastro
const customerRows: [string, string | null, string, string, number][] = [
  ['Amanda Nogueira', 'amanda.nogueira@gmail.com', '+55 11 99951-1001', 'Rua Imbuia, 280 - Tatuapé - São Paulo/SP', 11],
  ['Bruno Carvalho', 'bruno.carvalho@studio.com', '+55 11 99842-1002', 'Rua das Cerejeiras, 88 - Mooca - São Paulo/SP', 10],
  ['Camila Mendes', 'camila.mendes@interiores.com', '+55 21 99773-1003', 'Av. Atlântica, 1700 - Copacabana - Rio de Janeiro/RJ', 9],
  ['Daniel Costa', 'daniel.costa@arquitetura.com', '+55 31 98888-1101', 'Rua Ipê Roxo, 41 - Savassi - Belo Horizonte/MG', 9],
  ['Eduarda Lima', null, '+55 51 99777-1201', 'Rua Padre Chagas, 230 - Moinhos - Porto Alegre/RS', 8],
  ['Felipe Rocha', 'felipe.rocha@decor.co', '+55 61 99666-1301', 'SHN Quadra 2 - Asa Norte - Brasília/DF', 8],
  ['Gabriela Teixeira', 'gabriela.tx@hotmail.com', '+55 41 99555-1401', 'Rua Vicente Machado, 2500 - Batel - Curitiba/PR', 7],
  ['Henrique Prado', 'henrique.prado@residencial.com', '+55 62 99444-1501', 'Rua T-63, 500 - Setor Bueno - Goiânia/GO', 7],
  ['Isabela Figueiredo', 'isa.fig@projetos.com', '+55 71 99333-1601', 'Av. Tancredo Neves, 1900 - Caminho das Árvores - Salvador/BA', 7],
  ['João Victor Reis', null, '+55 82 99222-1701', 'Rua dos Ipês, 515 - Ponta Verde - Maceió/AL', 6],
  ['Larissa Pires', 'larissa.pires@estudio.com', '+55 48 99111-1801', 'Av. Beira-Mar Norte, 900 - Centro - Florianópolis/SC', 6],
  ['Marcos Tavares', 'marcos.tavares@obra.com', '+55 86 99000-1901', 'Av. Frei Serafim, 1122 - Centro - Teresina/PI', 6],
  ['Natália Borges', 'natalia.borges@lume.com', '+55 85 98981-2001', 'Rua Barbosa de Freitas, 620 - Aldeota - Fortaleza/CE', 5],
  ['Otávio Simões', 'otavio.simoes@atelier.com', '+55 84 98882-2002', 'Av. Prudente de Morais, 1540 - Tirol - Natal/RN', 5],
  ['Patrícia Neves', 'patricia.neves@moveis.com', '+55 91 98773-2003', 'Av. Nazaré, 905 - Nazaré - Belém/PA', 5],
  ['Rafaela Moreira', 'rafaela.moreira@house.co', '+55 27 98664-2004', 'Rua Aleixo Netto, 1550 - Praia do Canto - Vitória/ES', 4],
  ['Thiago Martins', 'thiago.martins@designpro.com', '+55 83 98555-2005', 'Av. Epitácio Pessoa, 2700 - Manaíra - João Pessoa/PB', 4],
  ['Vanessa Duarte', 'vanessa.duarte@studio.com', '+55 67 98446-2006', 'Rua 14 de Julho, 3300 - Centro - Campo Grande/MS', 4],
  ['Wesley Andrade', 'wesley.andrade@residencial.com', '+55 95 98337-2007', 'Av. Ville Roy, 8200 - Caçari - Boa Vista/RR', 3],
  ['Yasmin Almeida', 'yasmin.almeida@atelier.com', '+55 69 98228-2008', 'Rua José Bonifácio, 1200 - Olaria - Porto Velho/RO', 3],
]

interface Part {
  name: string
  measurements: string
  quantity: number
}

const part = (name: string, measurements: string, quantity = 1): Part => ({ name, measurements, quantity })

// penteadeiras e espelhos: nome, descrição, preço em reais, peças
const productRows: [string, string, number, Part[]][] = [
  [
    'Penteadeira Camarim Slim 90 cm',
    'Penteadeira compacta com gaveteiro e moldura com iluminação LED.',
    1470,
    [part('Tampo MDF BP', '90 x 45 cm'), part('Moldura para LED', '90 x 70 cm'), part('Gaveteiro 3 gavetas', '35 x 40 cm')],
  ],
  [
    'Penteadeira Camarim Clássica 120 cm',
    'Modelo intermediário com tampo amplo e espelho iluminado.',
    1690,
    [part('Tampo MDF BP', '120 x 50 cm'), part('Moldura para LED', '120 x 80 cm'), part('Gaveteiro 4 gavetas', '40 x 45 cm')],
  ],
  [
    'Penteadeira Camarim Premium 140 cm',
    'Versão premium com torre lateral e acabamento reforçado.',
    1910,
    [part('Tampo MDF naval', '140 x 55 cm'), part('Moldura dupla LED', '140 x 90 cm'), part('Torre lateral 5 gavetas', '45 x 45 cm')],
  ],
  [
    'Espelho Camarim Retangular 70 x 100 cm',
    'Espelho lapidado com moldura em MDF e fita LED embutida.',
    1010,
    [part('Espelho lapidado', '70 x 100 cm'), part('Moldura MDF laqueada', '74 x 104 cm'), part('Kit fita LED 12V', '5 m')],
  ],
  [
    'Espelho Camarim Redondo 80 cm',
    'Espelho redondo com iluminação perimetral e acabamento em laca.',
    1165,
    [part('Espelho lapidado redondo', '80 cm'), part('Moldura circular MDF', '84 cm'), part('Kit fita LED 12V', '4 m')],
  ],
  [
    'Espelho Corpo Inteiro Camarim 60 x 180 cm',
    'Espelho vertical com estrutura reforçada para quarto e closet.',
    1420,
    [part('Espelho lapidado vertical', '60 x 180 cm'), part('Moldura MDF reforçada', '64 x 184 cm'), part('Suporte traseiro metálico', '58 x 170 cm', 2)],
  ],
]

type Item = [description: string, quantity: number, unitPrice: number]

// código, status, meses atrás, dias após o início do mês (criação, alteração, entrega), itens.
// O cliente é o de mesma posição na lista.
const orderRows: [string, OrderStatus, number, [number, number | null, number], Item[]][] = [
  ['BEL-2025-001', OrderStatus.Delivered, 5, [4, 15, 16], [['Penteadeira Camarim Slim 90 cm (branco fosco)', 4, 1450], ['Espelho Camarim Retangular 70 x 100 cm', 4, 1010]]],
  ['BEL-2025-002', OrderStatus.Delivered, 5, [12, 23, 24], [['Penteadeira Camarim Clássica 120 cm', 4, 1620], ['Espelho Camarim Redondo 80 cm', 4, 970]]],
  ['BEL-2025-003', OrderStatus.Delivered, 4, [5, 14, 15], [['Penteadeira Camarim Slim 90 cm (freijó)', 3, 1520], ['Espelho Camarim Retangular 80 x 110 cm', 4, 1290]]],
  ['BEL-2025-004', OrderStatus.Delivered, 4, [13, 24, 25], [['Penteadeira Camarim Premium 140 cm', 3, 1880], ['Espelho Camarim Redondo 90 cm', 3, 1740]]],
  ['BEL-2025-005', OrderStatus.Delivered, 3, [3, 13, 14], [['Penteadeira Camarim Clássica 120 cm (off-white)', 3, 1690], ['Espelho Corpo Inteiro Camarim 60 x 180 cm', 4, 1220]]],
  ['BEL-2025-006', OrderStatus.Delivered, 3, [12, 22, 23], [['Penteadeira Camarim Premium 140 cm (nogueira)', 3, 1790], ['Espelho Camarim Retangular 70 x 100 cm (borda fina)', 5, 994]]],
  ['BEL-2025-007', OrderStatus.Delivered, 2, [4, 14, 15], [['Penteadeira Camarim Slim 90 cm (laca areia)', 4, 1380], ['Espelho Camarim Redondo 80 cm (LED quente)', 4, 1165]]],
  ['BEL-2025-008', OrderStatus.Delivered, 2, [14, 24, 25], [['Penteadeira Camarim Clássica 120 cm (fendi)', 4, 1580], ['Espelho Camarim Retangular 60 x 90 cm', 4, 900]]],
  ['BEL-2026-009', OrderStatus.Delivered, 1, [4, 13, 14], [['Penteadeira Camarim Premium 140 cm (grafite)', 3, 1980], ['Espelho Corpo Inteiro Camarim 60 x 180 cm (LED frio)', 3, 1500]]],
  ['BEL-2026-010', OrderStatus.Delivered, 1, [12, 22, 23], [['Penteadeira Camarim Slim 90 cm (amadeirado claro)', 4, 1470], ['Espelho Camarim Retangular 70 x 100 cm (LED neutro)', 4, 950]]],
  ['BEL-2026-011', OrderStatus.Delivered, 0, [3, 11, 12], [['Penteadeira Camarim Clássica 120 cm (carvalho)', 3, 1760], ['Espelho Camarim Redondo 80 cm (LED smart)', 4, 1245]]],
  ['BEL-2026-012', OrderStatus.Delivered, 0, [9, 17, 18], [['Penteadeira Camarim Premium 140 cm (amêndoa)', 3, 1910], ['Espelho Camarim Retangular 80 x 110 cm (moldura laqueada)', 3, 1400]]],
  // ainda não entregues
  ['BEL-2026-013', OrderStatus.InProduction, 0, [14, 18, 28], [['Penteadeira Camarim Slim 90 cm (projeto em andamento)', 3, 1490], ['Espelho Corpo Inteiro Camarim 60 x 180 cm (projeto em andamento)', 3, 1420]]],
  ['BEL-2026-014', OrderStatus.Shipped, 0, [16, 20, 26], [['Espelho Camarim Redondo 90 cm', 4, 1210], ['Moldura reforçada para espelho redondo', 4, 760]]],
  ['BEL-2026-015', OrderStatus.Pending, 0, [19, null, 35], [['Penteadeira Camarim Infantil 80 cm', 3, 1350], ['Espelho Camarim Retangular 60 x 80 cm', 3, 800]]],
]

const { Materials, Labor, Logistics, Utilities, Other } = ExpenseCategory

// descrição, valor em reais, categoria, meses atrás, dias após o início do mês, observação
const expenseRows: [string, number, ExpenseCategory, number, number, string?][] = [
  ['Reposição de MDF branco TX', 620, Materials, 5, 8, 'Compra para lote inicial do mês'],
  ['Pagamento ajudante de montagem', 780, Labor, 5, 21],
  ['Frete de espelhos lapidados', 950, Logistics, 4, 10, 'Entrega da vidraçaria parceira'],
  ['Energia elétrica da oficina', 640, Utilities, 4, 24],
  ['Ferragens e corrediças telescópicas', 730, Materials, 3, 9],
  ['Manutenção preventiva da seccionadora', 890, Labor, 3, 22, 'Troca de correias e ajuste'],
  ['Frete para entregas na capital', 1020, Logistics, 2, 11],
  ['Conta de água e limpeza', 560, Utilities, 2, 25],
  ['Compra de fitas LED 12V', 840, Materials, 1, 7, 'Lote mensal de iluminação'],
  ['Diária extra de montagem', 680, Labor, 1, 20],
  ['Insumos diversos (parafusos/colas)', 510, Other, 0, 6],
  ['Frete de chapas sob medida', 920, Logistics, 0, 19],
]

// planejamentos concluídos: posição do produto, quantidade, meses atrás, dia planejado, dia da conclusão
const completedRows: [number, number, number, number, number][] = [
  [1, 5, 5, 6, 12],
  [3, 7, 5, 19, 22],
  [0, 6, 4, 8, 16],
  [4, 8, 4, 22, 27],
  [2, 4, 3, 7, 15],
  [5, 5, 3, 21, 28],
  [1, 5, 2, 9, 17],
  [3, 7, 2, 20, 26],
  [0, 6, 1, 10, 18],
  [4, 7, 1, 24, 29],
]

const DAY = 24 * 60 * 60_000

/** Datas em UTC, relativas a `now`. */
function calendar(now: Date) {
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth()

  return {
    /** Início do mês de `months` atrás mais `days` dias. */
    ofMonth: (months: number, days: number) => new Date(Date.UTC(year, month - months, 1 + days)),
    /** O mesmo dia e hora de `months` atrás, sem passar do fim do mês. */
    monthsAgo(months: number) {
      const date = new Date(now)
      date.setUTCDate(1)
      date.setUTCMonth(month - months)
      const lastDay = new Date(Date.UTC(year, month - months + 1, 0)).getUTCDate()
      date.setUTCDate(Math.min(now.getUTCDate(), lastDay))
      return date
    },
  }
}

const instant = (date: Date) => date.toISOString()
const day = (date: Date) => date.toISOString().slice(0, 10)
const after = (date: Date, ms: number) => new Date(date.getTime() + ms)

export function seed(db: Db, { clear = false } = {}) {
  const now = new Date()
  const { ofMonth, monthsAgo } = calendar(now)

  db.transaction((tx) => {
    if (clear) {
      for (const table of tables) tx.delete(table).run()
    } else if (tables.some((table) => tx.select().from(table).limit(1).all().length)) {
      throw new Error('O banco já tem dados. Use "npm run seed -- --limpar" para apagar tudo e gravar de novo.')
    }

    const customerIds = customerRows.map(([name, email, phone, address, months]) => {
      const id = randomUUID()
      tx.insert(customers).values({ id, name, email, phone, address, createdAt: instant(monthsAgo(months)) }).run()
      return id
    })

    const catalog = productRows.map(([name, description, price, parts]) => {
      const id = randomUUID()
      tx.insert(products)
        .values({ id, name, description, defaultSalePriceCents: toCents(price), isActive: true, createdAt: instant(monthsAgo(8)) })
        .run()
      for (const item of parts) tx.insert(productParts).values({ id: randomUUID(), productId: id, ...item }).run()
      return { id, parts }
    })

    orderRows.forEach(([code, status, months, [created, updated, delivery], rows], index) => {
      const id = randomUUID()
      const items = rows.map(([description, quantity, unitPrice]) => ({ description, quantity, unitPriceCents: toCents(unitPrice) }))
      tx.insert(orders)
        .values({
          id,
          code,
          customerId: customerIds[index]!,
          status,
          totalAmountCents: orderTotalCents(items),
          deliveryDate: day(ofMonth(months, delivery)),
          createdAt: instant(ofMonth(months, created)),
          updatedAt: updated === null ? null : instant(ofMonth(months, updated)),
        })
        .run()
      for (const item of items) tx.insert(orderItems).values({ id: randomUUID(), orderId: id, ...item }).run()
    })

    for (const [description, amount, category, months, days, notes] of expenseRows) {
      tx.insert(expenses)
        .values({
          id: randomUUID(),
          description,
          amountCents: toCents(amount),
          category,
          expenseDate: day(ofMonth(months, days)),
          notes,
          createdAt: instant(now),
        })
        .run()
    }

    const schedules = [
      ...completedRows.map(([product, quantity, months, planned, completed]) => ({
        product,
        quantity,
        status: ProductionStatus.Completed,
        scheduledDate: day(ofMonth(months, planned)),
        createdAt: instant(monthsAgo(months)),
        updatedAt: instant(after(monthsAgo(months), completed * DAY)),
      })),
      // em andamento hoje e planejado para daqui a 3 dias
      {
        product: 2,
        quantity: 4,
        status: ProductionStatus.InProgress,
        scheduledDate: day(now),
        createdAt: instant(after(now, -DAY)),
        updatedAt: instant(after(now, -30 * 60_000)),
      },
      {
        product: 5,
        quantity: 4,
        status: ProductionStatus.Planned,
        scheduledDate: day(after(now, 3 * DAY)),
        createdAt: instant(now),
        updatedAt: null,
      },
    ]

    for (const { product, ...schedule } of schedules) {
      const id = randomUUID()
      const { id: productId, parts } = catalog[product]!
      tx.insert(productionSchedules).values({ id, productId, ...schedule }).run()
      for (const item of scheduleParts(parts, schedule.quantity)) {
        tx.insert(productionScheduleParts).values({ id: randomUUID(), productionScheduleId: id, ...item }).run()
      }
    }
  })
}

/** Só grava no banco de desenvolvimento; qualquer outro caminho é recusado antes de abrir o arquivo. */
export function runSeed(file: string, options: { clear?: boolean } = {}) {
  if (path.resolve(file) !== path.resolve(devDatabase)) {
    throw new Error(`O seed só grava no banco de desenvolvimento (server/data/dev.db), e não em ${file}.`)
  }
  const { sqlite, db } = openDatabase(file)
  try {
    runMigrations(db, migrationsDir)
    seed(db, options)
  } finally {
    sqlite.close()
  }
}

// com a letra da unidade diferente (c:\ e C:\), a comparação direta falharia no Windows
const realPath = (file: string) => fs.realpathSync.native(file)

if (process.argv[1] && realPath(process.argv[1]) === realPath(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2)
  try {
    if (args.some((arg) => arg !== '--limpar')) throw new Error('Uso: npm run seed [-- --limpar]')
    runSeed(devDatabase, { clear: args.includes('--limpar') })
    console.log('Dados de desenvolvimento gravados em server/data/dev.db.')
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
