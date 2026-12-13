/**
 * Formato de inspección de equipos de emergencia de Prebel (archivo
 * «Preguntas por elemento»): 9 tipos de elemento y su cuestionario.
 *
 * Las filas usan el mismo formato que la hoja «Preguntas» de la carga masiva,
 * así el seed las valida con las mismas reglas del editor de preguntas.
 * La fotografía del elemento no va aquí: toda inspección la exige aparte.
 */
import type { QuestionRowInput } from "../src/lib/import-questions";

export interface FormatType {
  code: string;
  name: string;
  questions: QuestionRowInput[];
}

type Row = [
  text: string,
  responseType: string,
  options?: string,
  nonCompliant?: string,
  min?: string,
  required?: string,
  priority?: string,
  tracksExpiry?: string,
  helpText?: string,
];

const YN = (t: string, p = "Media", nc = ""): Row => [t, "Sí/No", "", nc, "", "Sí", p];
const BM = (t: string, p = "Media", opts = "Bueno / Malo", nc = "Malo"): Row => [t, "Selección", opts, nc, "", "Sí", p];
const QTY = (t: string): Row => [t, "Número", "", "", "1", "Sí", "Media", "", "Cantidad disponible (0 = faltante)"];
const TXT = (t: string, req = "No", help = ""): Row => [t, "Texto", "", "", "", req, "", "", help];

const Q: Record<string, Row[]> = {
  EXT: [
    ["Tipo de extintor", "Selección", "ABC / CO2 / H2O / Agente limpio / Solkaflam", "", "", "Sí", "", "", "Dato informativo"],
    TXT("Capacidad", "No", "Ej.: 10 lb, 20 lb"),
    YN("¿Tiene la señalización correspondiente?"),
    YN("¿El sello de seguridad se encuentra en buen estado?"),
    YN("¿El cilindro está libre de golpes, óxido o daños?"),
    YN("¿La manguera está en buen estado, sin grietas ni obstrucciones?"),
    ["¿El manómetro indica presión adecuada y está visible?", "Sí/No/No aplica", "", "No", "", "Sí", "Alta", "", "No aplica para CO2"],
    ["¿Cuál es la presión del extintor? (PSI)", "Número", "", "", "", "No", "", "", "Para extintores CO2 no aplica"],
    YN("¿La válvula se encuentra en buen estado?"),
    YN("¿El pasador de seguridad está presente y asegurado?"),
    ["¿El difusor está limpio y sin daños?", "Sí/No/No aplica", "", "No", "", "Sí", "Media", "", "Solo aplica para CO2"],
    YN("¿El soporte está fijo, sin daños y asegura el extintor correctamente?"),
    YN("¿La rotulación (etiquetas) está completa, legible y actualizada?"),
    YN("¿El extintor tiene fecha de prueba hidrostática vigente?", "Alta"),
    ["Fecha de la prueba hidrostática", "Fecha", "", "", "", "No", "", "", "Mes y año de la última prueba"],
    YN("¿Es accesible, sin ningún tipo de obstrucción?", "Alta"),
    YN("¿Está limpio, sin polvo, grasa o suciedad?"),
    [
      "Fecha de vencimiento de la recarga",
      "Fecha",
      "",
      "",
      "",
      "Sí",
      "Crítica",
      "Sí",
      "¿Cuál es la fecha de vencimiento del extintor? Al pasar genera alerta crítica y plan de acción",
    ],
    YN("¿El anillo de mantenimiento se encuentra en óptimas condiciones?"),
    YN("¿El extintor se encuentra en buen estado?", "Alta"),
    YN("¿El extintor se encuentra apto para su uso?", "Crítica"),
  ],
  GCI: [
    BM("Estado de la rosca de la tubería"),
    BM("Estado de la manguera", "Alta"),
    BM("Estado del enrolle de la manguera"),
    BM("Estado del aseo de la manguera"),
    BM("Estado del cuerpo de la manguera", "Alta"),
    BM("Estado de la boquilla o pitón de salida", "Alta"),
    BM("Estado del gabinete"),
    BM("Estado de los accesorios (llave)"),
    BM("Seguridad del gabinete (seguridad y señalización)"),
    BM("Estado de la bomba de la red contra incendio", "Crítica"),
    YN("¿El gabinete se encuentra operativo para su uso?", "Crítica"),
  ],
  BOTF: [
    ...[
      "Frascos de agua destilada o solución salina 0,9%",
      "Frasco de jabón yodado",
      "Gasa estéril (sobres)",
      "Micropore",
      "Parche ocular",
      "Bajalenguas",
      "Tijera corta-todo (punta roma)",
      "Mantas térmicas",
      "Guantes de vinilo (cajas)",
      "Crema sulfaplata",
      "Gotas Lacryl",
      "Aplicadores de algodón",
      "Curas",
      "Suero oral",
      "Alcohol antiséptico",
      "Vendas de gasa de 5 x 5",
      "Vendas de gasa de 5 x 2",
      "Tensiómetro digital",
      "Termómetro",
      "Pulsioxímetro",
      "Mascarillas quirúrgicas desechables",
    ].map(QTY),
    TXT("Fechas de vencimiento de los elementos a los que aplique", "No", "Si hay alguno vencido, retírelo y solicite reposición"),
    YN("¿Se requiere reponer algún elemento del botiquín?", "Media", "Sí"),
    BM("Camilla fija: estado de la cojinería", "Media", "Bueno / Regular / Malo", "Malo"),
    BM("Camilla fija: estado de los soportes a piso", "Media", "Estables / Inestables / Con deformaciones", "Inestables / Con deformaciones"),
    YN("¿La camilla está apta para su uso?", "Alta"),
  ],
  BOTM: [
    ...[
      "Frascos de agua destilada o solución salina 0,9%",
      "Frasco de Isodine jabón",
      "Gasa estéril (sobres)",
      "Apósitos de gasa grande",
      "Micropore",
      "Vendas de gasa de 5 x 5",
      "Vendas de gasa de 5 x 2",
      "Vendas triangulares en algodón (140 x 90 cm)",
      "Parche ocular",
      "Bajalenguas",
      "Tijera corta-todo",
      "Linterna pequeña de bolsillo",
      "Juegos de inmovilizadores",
      "Mantas térmicas",
      "Pares de guantes de vinilo",
      "Mascarillas quirúrgicas desechables",
      "Mascarillas N95",
    ].map(QTY),
    TXT("Fechas de vencimiento de los elementos a los que aplique", "No", "Si hay alguno vencido, retírelo y solicite reposición"),
    YN("¿Se requiere reponer algún elemento del botiquín móvil?", "Media", "Sí"),
  ],
  ALA: [
    YN("¿Se encuentra despejada y de fácil acceso?"),
    YN("¿La estructura está en buen estado?"),
    YN("¿Funciona al realizar la prueba?", "Crítica"),
  ],
  LUZ: [
    YN("¿Se encuentra limpia?"),
    YN("¿Funcionó en la prueba de encendido / apagado?", "Alta"),
    YN("¿La lámpara está despejada y la luz testigo de funcionamiento encendida?"),
    YN("¿Las conexiones están en buen estado?"),
    YN("¿La lámpara se encuentra operativa?", "Alta"),
  ],
  CAM: [
    BM("Estado de la señalización"),
    BM("Estado de la instalación (sitio de ubicación)"),
    BM("Estado del arnés inmovilizador", "Alta", "Bueno / Incompleto / Malo", "Incompleto / Malo"),
    BM("Estado de limpieza"),
    BM("Estado de la estructura", "Alta"),
    YN("¿La camilla se encuentra en condiciones de uso?", "Crítica"),
  ],
  KDD: [
    ...[
      "Paño absorbente",
      "Absorbente para líquido",
      "Monogafas de seguridad",
      "Guantes de nitrilo",
      "Protector respiratorio",
      "Cartucho de gases y vapores",
      "Cartucho de partículas",
      "Cartucho de amoniaco",
      "Material absorbente multipropósito (GecaB o arena)",
      "Almohada absorbente",
      "Cordón absorbente",
      "Cinta de señalización",
      "Bolsa plástica transparente",
      "Pala antichispa",
    ].map(QTY),
    YN("¿Los respiradores se encuentran guardados en bolsa plástica sellable o cerrada?"),
    YN("¿Las gafas de seguridad están sin fisuras ni deterioro que limite la visión, con elásticos completos?"),
    YN("¿Los guantes de nitrilo están sin rotos o fisuras?"),
    YN("¿Se requiere reponer algún elemento del kit de derrames?", "Media", "Sí"),
  ],
  DLO: [
    BM("Estado de la estructura de la ducha lavaojos", "Media", "Buena / Mala", "Mala"),
    YN("¿Se realiza limpieza general del sistema?"),
    YN("¿Se evidencian fugas de agua?", "Alta", "Sí"),
    BM("Estado de las haladeras", "Media", "Buena / Mala", "Mala"),
    YN("¿Los lavaojos tienen protectores?"),
    YN("¿Está señalizada y demarcada correctamente?"),
    YN("¿Se encuentra el área libre de obstáculos?", "Alta"),
    BM("Estado de los protectores del lavaojos"),
    YN("¿El agua sale limpia?", "Alta"),
    YN("¿La ducha se encuentra operativa?", "Crítica"),
  ],
};

const TYPES: [code: string, name: string][] = [
  ["EXT", "Extintor"],
  ["GCI", "Gabinete contra incendio"],
  ["BOTF", "Botiquín fijo"],
  ["BOTM", "Botiquín móvil"],
  ["ALA", "Alarma"],
  ["LUZ", "Lámpara de emergencia"],
  ["CAM", "Camilla"],
  ["KDD", "Kit de derrames"],
  ["DLO", "Ducha lavaojos"],
];

export const INSPECTION_FORMAT: FormatType[] = TYPES.map(([code, name]) => ({
  code,
  name,
  questions: Q[code].map(
    ([text, responseType, options = "", nonCompliant = "", min = "", required = "Sí", priority = "", tracksExpiry = "", helpText = ""]) => {
      const evaluable = !["Texto", "Foto"].includes(responseType);
      return {
        text,
        responseType,
        options,
        nonCompliant,
        min,
        max: "",
        required,
        generatesFinding: evaluable ? "Sí" : "No",
        priority: evaluable ? priority || "Media" : "",
        tracksExpiry: tracksExpiry || "No",
        helpText,
      };
    },
  ),
}));
