-- SQL Server 2008 R2+. Run in the application database before deploying the API.
-- The existing pronounce column can contain mixed accents or media links.
-- Keep it untouched. A missing dialect is NULL.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF @@TRANCOUNT <> 0 OR OBJECT_ID(N'dbo.tbl_question', N'U') IS NULL
BEGIN
    RAISERROR(N'Chọn database của ứng dụng và mở cửa sổ truy vấn mới.', 16, 1);
    RETURN;
END;
BEGIN TRY
    BEGIN TRANSACTION;
    IF COL_LENGTH('dbo.tbl_question','pronounce_uk') IS NULL
        EXEC(N'ALTER TABLE dbo.tbl_question ADD pronounce_uk nvarchar(200) NULL');
    IF COL_LENGTH('dbo.tbl_question','pronounce_us') IS NULL
        EXEC(N'ALTER TABLE dbo.tbl_question ADD pronounce_us nvarchar(200) NULL');
    IF (SELECT COUNT(*) FROM sys.columns
        WHERE object_id=OBJECT_ID(N'dbo.tbl_question') AND name IN ('pronounce_uk','pronounce_us')
          AND system_type_id = 231 AND max_length >= 400 AND is_nullable = 1) <> 2
        RAISERROR(N'Kiểm tra kiểu dữ liệu hai cột IPA. Cần NVARCHAR(200) cho mỗi cột.', 16, 1);
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    DECLARE @message nvarchar(2048);
    SET @message = ERROR_MESSAGE();
    RAISERROR(N'%s', 16, 1, @message);
END CATCH;
