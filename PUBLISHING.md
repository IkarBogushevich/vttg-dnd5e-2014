# Публикация через манифест

Репозиторий — https://github.com/IkarBogushevich/vttg-dnd5e-2014
Канал установки — https://github.com/IkarBogushevich/vttg-dnd5e-2014/releases/latest/download/system.json

Идентификатор системы и канал компендиумов — dnd5e-2014-ikarushka. У TTG Club идентификатор dnd5e-2014, поэтому версии устанавливаются отдельно. Старый локальный мир автоматически не мигрируется.

Релиз содержит два файла. system.json доступен отдельно, его download ведёт на ZIP конкретной версии. В ZIP system.json, client.js, client.css и data лежат в корне. Такой состав соответствует README и workflow TTG Club. Тексты книг и игровые миры в релиз не включаются.

Для выпуска новой версии после проверки изменений создайте тег vX.Y.Z и отправьте его в GitHub. Workflow проставляет адреса, собирает систему и создаёт GitHub Release. Манифест latest остаётся постоянным, download привязан к тегу. Каждый релиз содержит ATTRIBUTION.md, LICENSE, LICENSE-UPSTREAM и LICENSE-ADAPTATION.md.

Не включайте local-content, PDF, книги, секреты и SDK хоста в публичный архив. Полную проверку типов делайте с исходниками хоста соответствующей версии.
