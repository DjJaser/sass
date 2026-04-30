import { REST, Routes, SlashCommandBuilder } from "discord.js";
import * as configModule from "./config.js";
import { buildBudgetCommandChoices } from "./budget-system.js";

const config = configModule.config ?? configModule.default;
const assertConfig = configModule.assertConfig;

assertConfig();

function addBudgetChoices(option) {
  for (const choice of buildBudgetCommandChoices()) {
    option.addChoices(choice);
  }

  return option;
}

const commands = [
  new SlashCommandBuilder().setName("bank").setDescription("يفتح واجهة البنك العربي"),
  new SlashCommandBuilder().setName("bank-police").setDescription("يفتح لوحة خدمات الداخلية البنكية"),
  new SlashCommandBuilder().setName("gun").setDescription("يفتح واجهة شراء السلاح"),
  new SlashCommandBuilder().setName("gun2").setDescription("يفتح متجر الموارد والمعادن"),
  new SlashCommandBuilder().setName("موارد").setDescription("يفتح واجهة الموارد والتجميع والشراء"),
  new SlashCommandBuilder().setName("mdt").setDescription("يفتح نظام مخالفات الشرطة"),
  new SlashCommandBuilder().setName("car").setDescription("يفتح معرض السيارات وواجهة الشراء"),
  new SlashCommandBuilder().setName("police").setDescription("يفتح ميزانية وزارة الداخلية"),
  new SlashCommandBuilder().setName("ميزانيه-الدوله").setDescription("يفتح ميزانية الدولة"),
  new SlashCommandBuilder().setName("guard").setDescription("يفتح ميزانية الحرس الملكي"),
  new SlashCommandBuilder().setName("gang").setDescription("يفتح ميزانية العصابات"),
  new SlashCommandBuilder().setName("jus").setDescription("يفتح ميزانية وزارة العدل"),
  new SlashCommandBuilder().setName("طاولة-تصنيع").setDescription("يفتح واجهة طاولة التصنيع"),
  new SlashCommandBuilder()
    .setName("استخراج-طاولة-تصنيع")
    .setDescription("يعرض تفاصيل مستوى طاولة التصنيع")
    .addStringOption((option) =>
      option
        .setName("level")
        .setDescription("المستوى المطلوب")
        .setRequired(true)
        .addChoices(
          { name: "المستوى الأول", value: "level1" },
          { name: "المستوى الثاني", value: "level2" },
          { name: "المستوى الثالث", value: "level3" }
        )
    ),
  new SlashCommandBuilder()
    .setName("اضافه-مال-ميزانيه")
    .setDescription("إضافة مبلغ يدوي إلى ميزانية")
    .addStringOption((option) =>
      addBudgetChoices(option.setName("budget").setDescription("الميزانية المستهدفة").setRequired(true))
    )
    .addIntegerOption((option) =>
      option.setName("amount").setDescription("المبلغ").setRequired(true).setMinValue(1)
    ),
  new SlashCommandBuilder()
    .setName("خصم-مال-ميزانيه")
    .setDescription("خصم مبلغ يدوي من ميزانية")
    .addStringOption((option) =>
      addBudgetChoices(option.setName("budget").setDescription("الميزانية المستهدفة").setRequired(true))
    )
    .addIntegerOption((option) =>
      option.setName("amount").setDescription("المبلغ").setRequired(true).setMinValue(1)
    ),
  new SlashCommandBuilder()
    .setName("account-bank")
    .setDescription("حذف الحساب البنكي نهائيًا باستخدام الاسم المسجل")
    .addStringOption((option) =>
      option.setName("bank_name").setDescription("اسم البنك أو اسم صاحب الحساب").setRequired(true)
    ),
  new SlashCommandBuilder()
    .setName("add-money")
    .setDescription("إضافة مبلغ إلى حساب شخص")
    .addUserOption((option) => option.setName("member").setDescription("الشخص المستهدف").setRequired(true))
    .addIntegerOption((option) => option.setName("amount").setDescription("المبلغ").setRequired(true).setMinValue(1)),
  new SlashCommandBuilder()
    .setName("remove-money")
    .setDescription("خصم مبلغ من حساب شخص")
    .addUserOption((option) => option.setName("member").setDescription("الشخص المستهدف").setRequired(true))
    .addIntegerOption((option) => option.setName("amount").setDescription("المبلغ").setRequired(true).setMinValue(1)),
  new SlashCommandBuilder()
    .setName("معلومات")
    .setDescription("يعرض جميع معلومات الحساب البنكي لشخص")
    .addUserOption((option) => option.setName("member").setDescription("الشخص المستهدف").setRequired(true)),
  new SlashCommandBuilder()
    .setName("رؤيه-مخالفات")
    .setDescription("يعرض صورة المخالفات غير المسددة")
    .addUserOption((option) => option.setName("member").setDescription("الشخص المستهدف بشكل اختياري").setRequired(false)),
  new SlashCommandBuilder()
    .setName("سحب-ممتلكات")
    .setDescription("سحب جميع ممتلكات شخص وحجزها حكوميًا")
    .addUserOption((option) => option.setName("member").setDescription("الشخص المستهدف").setRequired(true))
    .addStringOption((option) => option.setName("reason").setDescription("سبب سحب الممتلكات").setRequired(true)),
  new SlashCommandBuilder()
    .setName("سحب-موارد")
    .setDescription("سحب مورد محدد من شخص أو تصفيره")
    .addUserOption((option) => option.setName("member").setDescription("الشخص المستهدف").setRequired(true))
    .addStringOption((option) =>
      option
        .setName("resource")
        .setDescription("المورد المطلوب")
        .setRequired(true)
        .addChoices(
          { name: "فحم", value: "coal" },
          { name: "نحاس", value: "copper" },
          { name: "حديد", value: "iron" },
          { name: "ألمنيوم", value: "aluminum" },
          { name: "كبريت", value: "sulfur" },
          { name: "بلاستيك", value: "plastic" }
        )
    )
    .addIntegerOption((option) => option.setName("amount").setDescription("الكمية المراد سحبها").setRequired(false).setMinValue(1))
    .addBooleanOption((option) => option.setName("zero").setDescription("تصفير هذا المورد بالكامل").setRequired(false)),
  new SlashCommandBuilder()
    .setName("اضافه-سلاح")
    .setDescription("إضافة سلاح لشخص مع الرتبة والإشعار")
    .addUserOption((option) => option.setName("member").setDescription("الشخص المستهدف").setRequired(true))
    .addStringOption((option) =>
      option
        .setName("weapon")
        .setDescription("السلاح المطلوب")
        .setRequired(true)
        .addChoices(
          { name: "M9", value: "m9" },
          { name: "Colt", value: "colt" }
        )
    )
    .addStringOption((option) =>
      option
        .setName("mode")
        .setDescription("ظ†ظˆط¹ ظ…ط¯ط© ط§ظ„ط³ظ„ط§ط­")
        .setRequired(true)
        .addChoices(
          { name: "ظ…ط¤ظ‚طھ", value: "temporary" },
          { name: "ظ„ط§ ظ†ظ‡ط§ط¦ظٹ", value: "permanent" }
        )
    ),
  new SlashCommandBuilder()
    .setName("add-car")
    .setDescription("إضافة سيارة إلى ممتلكات شخص")
    .addUserOption((option) => option.setName("member").setDescription("الشخص المستهدف").setRequired(true))
    .addStringOption((option) =>
      option.setName("vehicle").setDescription("اسم المركبة").setRequired(true).setAutocomplete(true)
    ),
  new SlashCommandBuilder()
    .setName("remove-car")
    .setDescription("سحب سيارة من ممتلكات شخص")
    .addUserOption((option) => option.setName("member").setDescription("الشخص المستهدف").setRequired(true))
    .addStringOption((option) =>
      option.setName("vehicle").setDescription("اسم المركبة").setRequired(true).setAutocomplete(true)
    ),
  new SlashCommandBuilder()
    .setName("car-price")
    .setDescription("تحديد سعر سيارة داخل المعرض")
    .addStringOption((option) =>
      option.setName("vehicle").setDescription("اسم المركبة").setRequired(true).setAutocomplete(true)
    )
    .addIntegerOption((option) =>
      option.setName("price").setDescription("السعر الجديد").setRequired(true).setMinValue(0)
    ),
  new SlashCommandBuilder()
    .setName("check-weapon")
    .setDescription("اختبار تحقق سلاح ER:LC يدويًا")
    .addStringOption((option) =>
      option.setName("roblox_username").setDescription("اسم اللاعب في روبلوكس").setRequired(true)
    )
    .addStringOption((option) =>
      option.setName("weapon").setDescription("اسم السلاح").setRequired(false)
    )
];

const rest = new REST({ version: "10" }).setToken(config.token);

await rest.put(
  Routes.applicationGuildCommands(config.clientId, config.guildId),
  { body: commands.map((command) => command.toJSON()) }
);

console.log("Slash commands registered successfully.");
