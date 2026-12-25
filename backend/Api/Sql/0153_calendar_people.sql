/*
    WHOM AN APPOINTMENT NAMES (0153).

    An appointment may name anyone its writer knows: a list of `{ ref, name }` (a person, a personal link, a contact
    of the address book, a person of the register), sealed like the notes of that appointment, under the area that
    seals them, so the same people read it. The service sees one more sealed field and nothing in it.
    `calendar_presence` stays for those who must be there and are notified.

    Only the list of allowed field names changes; nothing stored is touched.
*/

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_calendar_field_name'
           AND parent_object_id = OBJECT_ID(N'app.calendar_field')
           AND definition NOT LIKE N'%people%')
    ALTER TABLE app.calendar_field DROP CONSTRAINT ck_calendar_field_name;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_calendar_field_name'
               AND parent_object_id = OBJECT_ID(N'app.calendar_field'))
    ALTER TABLE app.calendar_field ADD CONSTRAINT ck_calendar_field_name
        CHECK (field IN (N'title', N'location', N'notes', N'link', N'link_label', N'people'));
GO
