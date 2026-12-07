# /// script
# requires-python = ">=3.10"
# dependencies = ["anki==26.9.4"]
#
# [tool.uv]
# exclude-newer = "2026-11-22T00:00:00Z"
# ///
"""Check flashcards' Anki files against Anki's own code: the `anki` package is Anki's Rust core.

  import-text FILE...   import each Anki-text file into a fresh collection with Anki's text import,
                        into a note type made with a field for each of the file's columns but its
                        tags, print what it made, and fail if a file adds no notes, leaves a field
                        empty, or puts one of the app's own header lines (#key:, #tts:,
                        #directions:) in a field

Run it through the Makefile: `make anki-check`. Its packages are pinned with hashes in
anki_check.py.lock (`uv lock --script`), none newer than the exclude-newer date above, and it runs
with no environment but PATH and HOME, so no exported secret reaches a package (the Phase 3 start
council's security F5).
"""

import os
import sys
import tempfile

from anki.collection import Collection, ImportCsvRequest

APP_HEADERS = ("#key:", "#tts:", "#directions:")


def note_type_for(col: Collection, fields: list[str]) -> int:
    """A note type with these fields, the first on the front and the rest on the back; its id."""
    model = col.models.new("flashcards check")
    for name in fields:
        col.models.add_field(model, col.models.new_field(name))
    template = col.models.new_template("Card 1")
    template["qfmt"] = "{{" + fields[0] + "}}"
    template["afmt"] = "{{FrontSide}}<hr id=answer>" + "<br>".join("{{" + name + "}}" for name in fields[1:])
    col.models.add_template(model, template)
    col.models.add(model)
    return model["id"]


def import_text(args: list[str]) -> int:
    if not args:
        print("import-text needs at least one file", file=sys.stderr)
        return 2
    failed = False
    for path in args:
        with tempfile.TemporaryDirectory() as tmp:
            col = Collection(os.path.join(tmp, "check.anki2"))
            try:
                metadata = col.get_csv_metadata(path, None)
                # Every column but the tags column is a field (columns count from 1).
                columns = [n for n in range(1, len(metadata.column_labels) + 1) if n != metadata.tags_column]
                fields = [metadata.column_labels[n - 1] for n in columns]
                metadata.global_notetype.id = note_type_for(col, fields)
                del metadata.global_notetype.field_columns[:]
                metadata.global_notetype.field_columns.extend(columns)
                col.import_csv(ImportCsvRequest(path=path, metadata=metadata))
                notes = [col.get_note(nid) for nid in col.find_notes("")]
                if not notes:
                    print(f"{path}: Anki added no notes", file=sys.stderr)
                    failed = True
                    continue
                deck = col.decks.name(col.get_card(notes[0].card_ids()[0]).did)
                print(f"{os.path.basename(path)}: {len(notes)} notes, fields {', '.join(fields)}, deck {deck}")
                # A deck name and a tag must stay text: Anki shows them raw through {{Deck}} and {{Tags}}.
                names = [deck] + [tag for note in notes for tag in note.tags]
                for name in names:
                    if "<" in name or ">" in name:
                        print(f"{path}: a deck name or tag holds raw HTML: {name!r}", file=sys.stderr)
                        failed = True
                for number, note in enumerate(notes, 1):
                    for name, value in note.items():
                        if not value.strip():
                            print(f"{path}: note {number}'s field {name} is empty", file=sys.stderr)
                            failed = True
                        if any(header in value for header in APP_HEADERS):
                            print(f"{path}: the field {name} holds an app header: {value!r}", file=sys.stderr)
                            failed = True
            finally:
                col.close()
    return 1 if failed else 0


COMMANDS = {"import-text": import_text}


def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] not in COMMANDS:
        print(__doc__, file=sys.stderr)
        return 2
    return COMMANDS[sys.argv[1]](sys.argv[2:])


if __name__ == "__main__":
    sys.exit(main())
