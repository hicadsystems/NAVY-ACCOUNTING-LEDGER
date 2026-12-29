CREATE DATABASE  IF NOT EXISTS `hicaddata` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;
USE `hicaddata`;
-- MySQL dump 10.13  Distrib 8.0.43, for Win64 (x86_64)
--
-- Host: localhost    Database: hicaddata
-- ------------------------------------------------------
-- Server version	9.4.0

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `ac_businessline`
--

DROP TABLE IF EXISTS `ac_businessline`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ac_businessline` (
  `busline` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `busdesc` varchar(25) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ac_costcentre`
--

DROP TABLE IF EXISTS `ac_costcentre`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ac_costcentre` (
  `unitcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `unitdesc` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ac_months`
--

DROP TABLE IF EXISTS `ac_months`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ac_months` (
  `cmonth` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mthdesc` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `accchart`
--

DROP TABLE IF EXISTS `accchart`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `accchart` (
  `acctcode1` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acctcode2` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acctcode3` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acctcode4` varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acctcode5` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acctcode6` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acctnumber` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(60) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acctcode7` varchar(60) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `oldnumber` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acctype` int DEFAULT NULL,
  `acctsubtype` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `subcode` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `accgroup` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blgroup1` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blgroupdes1` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blgroup2` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blgroupdes2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blgroup3` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blgroupdes3` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blgroup4` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blgroupdes4` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blsum1` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blsum2` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blsum3` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blsum4` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blsumdesc1` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blsumdesc2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blsumdesc3` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blsumdesc4` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfgroup1` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfgroup2` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfgroup3` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfgroup4` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfgroupdes1` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfgroupdes2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfgroupdes3` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfgroupdes4` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfsumdesc1` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfsumdesc2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfsumdesc3` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cfsumdesc4` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mggroup1` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mglgroup2` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mggroup3` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mggroup4` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mggroupdes1` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mggroupdes2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mggroupdes3` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mggroupdes4` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mgsum1` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mgsum2` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mgsum3` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mgsum4` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mgsumdesc1` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mgsumdesc2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mgsumdesc3` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mgsumdesc4` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `children`
--

DROP TABLE IF EXISTS `children`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `children` (
  `child_id` int NOT NULL AUTO_INCREMENT,
  `Empl_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `chname` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chstreet` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chtown` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Lgcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Statecode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chphone` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chemail` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chpobox` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Sex` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chactive` tinyint(1) DEFAULT '1',
  `dateofbirth` date DEFAULT NULL,
  `chschool` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT CURRENT_TIMESTAMP,
  `modifiedby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datemodified` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  `officeaddress` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `occupation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`child_id`),
  KEY `idx_children_empl` (`Empl_ID`),
  KEY `idx_children_active` (`chactive`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `db_classes`
--

DROP TABLE IF EXISTS `db_classes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `db_classes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `display_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `db_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_admin_roles`
--

DROP TABLE IF EXISTS `ef_admin_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_admin_roles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Display name e.g. "Finance Reviewer"',
  `description` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admin_role_name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Custom admin role definitions — feeds ef_user_roles.admin_role_id';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_allowances`
--

DROP TABLE IF EXISTS `ef_allowances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_allowances` (
  `id` int NOT NULL AUTO_INCREMENT,
  `service_no` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `allow_type` enum('AIRCREW','PILOT','SHIFT_DUTY','HAZARD','RENT_SUBSIDY','SBC','SPECIAL_FORCES','CALL_DUTY','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '0',
  `specify` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Details when type is OTHER',
  `gcb_number` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_allow_person_type` (`service_no`,`allow_type`),
  KEY `idx_allow_svcno` (`service_no`),
  KEY `idx_allowances_svc` (`service_no`),
  CONSTRAINT `fk_allow_person` FOREIGN KEY (`service_no`) REFERENCES `ef_personalinfos` (`serviceNumber`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=49629 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Allowance flags per personnel';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_audit_logs`
--

DROP TABLE IF EXISTS `ef_audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_audit_logs` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `table_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` enum('INSERT','UPDATE','DELETE','RESPONDED','CLOSED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `record_key` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Primary key value of the affected record',
  `old_values` json DEFAULT NULL,
  `new_values` json DEFAULT NULL,
  `performed_by` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Service number or system identifier',
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `performed_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_al_table` (`table_name`),
  KEY `idx_al_key` (`record_key`),
  KEY `idx_al_by` (`performed_by`),
  KEY `idx_al_at` (`performed_at`),
  KEY `idx_al_table_action` (`table_name`,`action`,`performed_at`),
  KEY `idx_al_performed_by` (`performed_by`,`performed_at`)
) ENGINE=InnoDB AUTO_INCREMENT=348 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='General write audit log — populated by audit middleware';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_bank_branches`
--

DROP TABLE IF EXISTS `ef_bank_branches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_bank_branches` (
  `bankcode` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `branchcode` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `branchname` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`bankcode`,`branchcode`),
  CONSTRAINT `ef_bank_branches_ibfk_1` FOREIGN KEY (`bankcode`) REFERENCES `ef_banks` (`bankcode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_banks`
--

DROP TABLE IF EXISTS `ef_banks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_banks` (
  `bankcode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `bankname` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `branchname` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `email` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `cbn_code` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `cbn_branch` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`bankcode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_branches`
--

DROP TABLE IF EXISTS `ef_branches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_branches` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `branchName` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_children`
--

DROP TABLE IF EXISTS `ef_children`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_children` (
  `id` int NOT NULL AUTO_INCREMENT,
  `service_no` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `child_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `birth_order` tinyint DEFAULT NULL COMMENT '1 = first child, 2 = second, etc.',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_children_svcno` (`service_no`),
  KEY `idx_children_svc` (`service_no`),
  CONSTRAINT `fk_children_person` FOREIGN KEY (`service_no`) REFERENCES `ef_personalinfos` (`serviceNumber`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=113198 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Children records per personnel';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_commands`
--

DROP TABLE IF EXISTS `ef_commands`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_commands` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `commandName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_contactus`
--

DROP TABLE IF EXISTS `ef_contactus`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_contactus` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `PersonName` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Ship` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Email` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `PhoneNumber` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Message` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Response` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_control`
--

DROP TABLE IF EXISTS `ef_control`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_control` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `ship` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `formtype` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ALL',
  `startdate` datetime NOT NULL,
  `enddate` datetime NOT NULL,
  `notes` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdby` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `datecreated` datetime NOT NULL,
  `processingyear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `commanderSignature` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `updatedby` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `updatedat` datetime DEFAULT NULL,
  `OfficersFormNo` int DEFAULT NULL,
  `RatingsFormNo` int DEFAULT NULL,
  `TrainingFormNo` int DEFAULT NULL,
  `audience` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ALL',
  PRIMARY KEY (`Id`),
  KEY `idx_control_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=23 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_documents`
--

DROP TABLE IF EXISTS `ef_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_documents` (
  `id` int NOT NULL AUTO_INCREMENT,
  `service_no` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `doc_type` enum('PASSPORT','NOK_PASSPORT','ALT_NOK_PASSPORT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_key` char(32) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL COMMENT 'Random hex key of the stored photo file',
  `file_ext` varchar(4) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL COMMENT 'Stored file extension: jpg, png, webp or gif',
  `cloudinary_id` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Cloudinary public_id — needed for deletions and transformations',
  `url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Full Cloudinary delivery URL',
  `uploaded_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Service number of uploader',
  `uploaded_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `replaced_at` datetime DEFAULT NULL COMMENT 'Set when a newer upload replaces this one',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_doc_person_type` (`service_no`,`doc_type`),
  UNIQUE KEY `uq_docs_file_key` (`file_key`),
  KEY `idx_docs_svcno` (`service_no`),
  KEY `idx_documents_svc` (`service_no`),
  CONSTRAINT `fk_docs_person` FOREIGN KEY (`service_no`) REFERENCES `ef_personalinfos` (`serviceNumber`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=70032 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Document and photo metadata per personnel';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_emolument_forms`
--

DROP TABLE IF EXISTS `ef_emolument_forms`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_emolument_forms` (
  `id` int NOT NULL AUTO_INCREMENT,
  `service_no` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `form_year` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Processing year e.g. 2025 — from ef_control.processingyear',
  `form_number` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Sequential form number assigned on submission',
  `payroll_class` varchar(5) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Payroll class of personnel at time of submission',
  `ship` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Denormalized from personalinfos for fast DO/FO queries',
  `command` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Denormalized from personalinfos for fast CPO queries',
  `status` enum('DRAFT','SUBMITTED','DO_REVIEWED','FO_APPROVED','CPO_CONFIRMED','REJECTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `snapshot` json DEFAULT NULL COMMENT 'Full personnel data snapshot at submission time',
  `submitted_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_form_person_year` (`service_no`,`form_year`),
  UNIQUE KEY `uq_ef_svcno_year` (`service_no`,`form_year`),
  KEY `idx_form_status` (`status`),
  KEY `idx_form_ship` (`ship`),
  KEY `idx_form_command` (`command`),
  KEY `idx_form_year` (`form_year`),
  KEY `idx_form_svcno` (`service_no`),
  KEY `idx_ef_service_ship` (`service_no`,`ship`),
  KEY `idx_ef_service_year` (`service_no`,`form_year`),
  KEY `idx_ef_status` (`status`),
  KEY `idx_ef_service_ship_status` (`service_no`,`ship`,`status`),
  CONSTRAINT `fk_form_person` FOREIGN KEY (`service_no`) REFERENCES `ef_personalinfos` (`serviceNumber`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=13321 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='One emolument form per personnel per year with full workflow status';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_entrymodes`
--

DROP TABLE IF EXISTS `ef_entrymodes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_entrymodes` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_form_approvals`
--

DROP TABLE IF EXISTS `ef_form_approvals`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_form_approvals` (
  `id` int NOT NULL AUTO_INCREMENT,
  `form_id` int NOT NULL,
  `action` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'e.g. SUBMITTED, DO_REVIEWED, FO_APPROVED, CPO_CONFIRMED, REJECTED',
  `from_status` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `to_status` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `performed_by` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Service number of the person who took this action',
  `performer_role` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'The emolument role they acted as e.g. DO, FO, CPO, PERSONNEL',
  `remarks` text COLLATE utf8mb4_unicode_ci COMMENT 'Required when action is REJECTED',
  `performed_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_approvals_form` (`form_id`),
  KEY `idx_approvals_by` (`performed_by`),
  KEY `idx_approvals_at` (`performed_at`),
  KEY `idx_fa_form_id` (`form_id`),
  KEY `idx_fa_performed_by` (`performed_by`,`performed_at`),
  CONSTRAINT `fk_approval_form` FOREIGN KEY (`form_id`) REFERENCES `ef_emolument_forms` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Immutable audit trail of all emolument form workflow actions';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_form_rejections`
--

DROP TABLE IF EXISTS `ef_form_rejections`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_form_rejections` (
  `id` int NOT NULL AUTO_INCREMENT,
  `form_id` int NOT NULL,
  `service_number` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `rejected_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_form_id` (`form_id`),
  KEY `idx_service_number` (`service_number`),
  KEY `idx_rejected_by` (`rejected_by`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_hr_employees`
--

DROP TABLE IF EXISTS `ef_hr_employees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_hr_employees` (
  `Empl_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Surname` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `OtherName` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Title` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TITLEDESC` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Sex` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `JobClass` varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Jobtitle` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaritalStatus` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Factory` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Location` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Birthdate` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DateEmpl` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DateLeft` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TELEPHONE` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `HOMEADDR` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_name` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Bankcode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankbranch` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BankACNumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `InternalACNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `StateofOrigin` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `LocalGovt` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TaxCode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NSITFcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NHFcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `seniorno` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `command` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_addr` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language1` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency1` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language2` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency2` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language3` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency3` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Country` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Height` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Weight` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BloodGroup` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Genotype` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entry_mode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Status` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datepmted` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateconfirmed` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `taxed` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradelevel` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradetype` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entitlement` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `town` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `nok_relation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `specialisation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `accomm_type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `qual_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sp_qual_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rent_subsidy` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `instruction_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `command_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `award` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payrollclass` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pfacode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `state` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `emolumentform` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateadded` datetime DEFAULT NULL,
  `exittype` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gsm_number` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nokphone` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `religion` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_loans`
--

DROP TABLE IF EXISTS `ef_loans`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_loans` (
  `id` int NOT NULL AUTO_INCREMENT,
  `service_no` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `loan_type` enum('FGSHLS','CAR','WELFARE','NNNCS','NNMFBL','PPCFS','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(15,2) DEFAULT NULL,
  `year_taken` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tenor` int DEFAULT NULL COMMENT 'Loan tenor in months',
  `balance` decimal(15,2) DEFAULT NULL,
  `specify` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Details when type is OTHER',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_loan_person_type` (`service_no`,`loan_type`),
  KEY `idx_loans_svcno` (`service_no`),
  KEY `idx_loans_svc` (`service_no`),
  CONSTRAINT `fk_loans_person` FOREIGN KEY (`service_no`) REFERENCES `ef_personalinfos` (`serviceNumber`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=201216 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Loan records per personnel — one row per loan type';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_localgovts`
--

DROP TABLE IF EXISTS `ef_localgovts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_localgovts` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `lgaName` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `StateId` int NOT NULL,
  PRIMARY KEY (`Id`),
  KEY `fk_lga_state` (`StateId`),
  CONSTRAINT `ef_localgovts_ibfk_1` FOREIGN KEY (`StateId`) REFERENCES `ef_states` (`StateId`),
  CONSTRAINT `fk_lga_state` FOREIGN KEY (`StateId`) REFERENCES `ef_states` (`StateId`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=816 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_menugroups`
--

DROP TABLE IF EXISTS `ef_menugroups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_menugroups` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Name` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `CreatedOn` datetime NOT NULL,
  `UpdatedOn` datetime NOT NULL,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_menus`
--

DROP TABLE IF EXISTS `ef_menus`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_menus` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Name` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Code` varchar(450) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Controller` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Action` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `MenuGroupId` int DEFAULT NULL,
  `IsActive` tinyint(1) NOT NULL,
  `CreatedOn` datetime NOT NULL,
  `UpdatedOn` datetime NOT NULL,
  PRIMARY KEY (`Id`),
  KEY `idx_menus_group` (`MenuGroupId`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_mig_hq_opds_dhq`
--

DROP TABLE IF EXISTS `ef_mig_hq_opds_dhq`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_mig_hq_opds_dhq` (
  `tbl` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `row_key` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `old_value` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `changed_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`tbl`,`row_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_nok`
--

DROP TABLE IF EXISTS `ef_nok`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_nok` (
  `id` int NOT NULL AUTO_INCREMENT,
  `service_no` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'FK to ef_personalinfos.serviceNumber',
  `nok_order` tinyint NOT NULL DEFAULT '1' COMMENT '1 = primary NOK, 2 = alternate NOK',
  `full_name` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `relationship` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'FK to ef_relationships.description — stored as text for portability',
  `phone1` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone2` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` text COLLATE utf8mb4_unicode_ci,
  `national_id` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `nok_acc` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_bank` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_nok_person_order` (`service_no`,`nok_order`),
  KEY `idx_nok_svcno` (`service_no`),
  KEY `idx_nok_svc` (`service_no`),
  CONSTRAINT `fk_nok_person` FOREIGN KEY (`service_no`) REFERENCES `ef_personalinfos` (`serviceNumber`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=75348 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Next of kin records — up to 2 per personnel';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_personalinfos`
--

DROP TABLE IF EXISTS `ef_personalinfos`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_personalinfos` (
  `Id` bigint NOT NULL AUTO_INCREMENT,
  `serviceNumber` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Surname` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `OtherName` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Title` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Rank` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Sex` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaritalStatus` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Birthdate` datetime DEFAULT NULL,
  `religion` text COLLATE utf8mb4_unicode_ci,
  `gsm_number` text COLLATE utf8mb4_unicode_ci,
  `gsm_number2` text COLLATE utf8mb4_unicode_ci,
  `email` text COLLATE utf8mb4_unicode_ci,
  `home_address` text COLLATE utf8mb4_unicode_ci,
  `Bankcode` text COLLATE utf8mb4_unicode_ci,
  `bankbranch` text COLLATE utf8mb4_unicode_ci,
  `BankACNumber` text COLLATE utf8mb4_unicode_ci,
  `pfacode` text COLLATE utf8mb4_unicode_ci,
  `payrollclass` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `specialisation` text COLLATE utf8mb4_unicode_ci,
  `command` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `branch` text COLLATE utf8mb4_unicode_ci,
  `ship` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `exittype` text COLLATE utf8mb4_unicode_ci,
  `DateEmpl` datetime DEFAULT NULL,
  `DateLeft` datetime DEFAULT NULL,
  `seniorityDate` datetime DEFAULT NULL,
  `yearOfPromotion` text COLLATE utf8mb4_unicode_ci,
  `expirationOfEngagementDate` datetime DEFAULT NULL,
  `StateofOrigin` text COLLATE utf8mb4_unicode_ci,
  `LocalGovt` text COLLATE utf8mb4_unicode_ci,
  `TaxCode` text COLLATE utf8mb4_unicode_ci,
  `nok_address` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_relation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_phone` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_email` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_nationalId` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_name` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_address2` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_relation2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_phone2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_email2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_nationalId2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_name2` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sp_name` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sp_phone` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sp_phone2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sp_email` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chid_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chid_name2` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chid_name3` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chid_name4` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entry_mode` text COLLATE utf8mb4_unicode_ci,
  `Status` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `taxed` text COLLATE utf8mb4_unicode_ci,
  `gradelevel` text COLLATE utf8mb4_unicode_ci,
  `gradetype` text COLLATE utf8mb4_unicode_ci,
  `entitlement` text COLLATE utf8mb4_unicode_ci,
  `town` text COLLATE utf8mb4_unicode_ci,
  `accomm_type` text COLLATE utf8mb4_unicode_ci,
  `GBC` text COLLATE utf8mb4_unicode_ci,
  `GBC_Number` text COLLATE utf8mb4_unicode_ci,
  `aircrew_allow` text COLLATE utf8mb4_unicode_ci,
  `shift_duty_allow` text COLLATE utf8mb4_unicode_ci,
  `hazard_allow` text COLLATE utf8mb4_unicode_ci,
  `rent_subsidy` text COLLATE utf8mb4_unicode_ci,
  `SBC_allow` text COLLATE utf8mb4_unicode_ci,
  `special_forces_allow` text COLLATE utf8mb4_unicode_ci,
  `other_allow` text COLLATE utf8mb4_unicode_ci,
  `NSITFcode` text COLLATE utf8mb4_unicode_ci,
  `NHFcode` text COLLATE utf8mb4_unicode_ci,
  `FGSHLS_loan` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `car_loan` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `welfare_loan` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NNNCS_loan` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NNMFBL_loan` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `div_off_name` text COLLATE utf8mb4_unicode_ci,
  `div_off_rank` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `div_off_svcno` text COLLATE utf8mb4_unicode_ci,
  `div_off_date` datetime DEFAULT NULL,
  `hod_name` text COLLATE utf8mb4_unicode_ci,
  `hod_rank` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `hod_svcno` text COLLATE utf8mb4_unicode_ci,
  `hod_date` datetime DEFAULT NULL,
  `cdr_name` text COLLATE utf8mb4_unicode_ci,
  `cdr_rank` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cdr_svcno` text COLLATE utf8mb4_unicode_ci,
  `cdr_date` datetime DEFAULT NULL,
  `emolumentform` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` text COLLATE utf8mb4_unicode_ci,
  `datecreated` datetime DEFAULT NULL,
  `dateModify` datetime DEFAULT NULL,
  `dateVerify` datetime DEFAULT NULL,
  `verifyBy` datetime DEFAULT NULL,
  `dateconfirmed` datetime DEFAULT NULL,
  `confirmedBy` text COLLATE utf8mb4_unicode_ci,
  `Anyother_Loan` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PPCFS_loan` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `division` text COLLATE utf8mb4_unicode_ci,
  `qualification` text COLLATE utf8mb4_unicode_ci,
  `runoutDate` datetime DEFAULT NULL,
  `Anyother_LoanYear` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `FGSHLS_loanYear` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NHFcodeYear` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NNMFBL_loanYear` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NNNCS_loanYear` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NSITFcodeYear` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PPCFS_loanYear` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `car_loanYear` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `welfare_loanYear` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `formNumber` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `AccountName` text COLLATE utf8mb4_unicode_ci,
  `pilot_allow` text COLLATE utf8mb4_unicode_ci,
  `classes` int DEFAULT NULL,
  `AcommodationStatus` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `appointment` text COLLATE utf8mb4_unicode_ci,
  `AddressofAcommodation` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_phone12` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_phone22` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `other_allowspecify` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `advanceDate` datetime DEFAULT NULL,
  `rankId` int NOT NULL,
  `FormYear` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `upload` tinyint(1) DEFAULT NULL,
  `NIN` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fo_date` datetime DEFAULT NULL,
  `fo_name` text COLLATE utf8mb4_unicode_ci,
  `fo_rank` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fo_svcno` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mypassporturl` text COLLATE utf8mb4_unicode_ci,
  `mynokpassporturl` text COLLATE utf8mb4_unicode_ci,
  `myalternatenokpassporturl` text COLLATE utf8mb4_unicode_ci,
  `call_duty_allow` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `uq_personalinfos_svcno` (`serviceNumber`),
  KEY `idx_pi_ship_status` (`ship`,`Status`),
  KEY `idx_pi_ship_status_emol` (`ship`,`Status`,`emolumentform`),
  KEY `idx_pi_command_status` (`command`,`Status`),
  KEY `idx_pi_command_status_emol` (`command`,`Status`,`emolumentform`),
  KEY `idx_pi_payrollclass_status` (`payrollclass`,`Status`),
  KEY `idx_pi_ship_classes_status` (`ship`,`classes`,`Status`),
  KEY `idx_pi_emolumentform` (`emolumentform`),
  KEY `idx_personalinfos_formNumber` (`formNumber`),
  FULLTEXT KEY `ft_pi_name` (`Surname`,`OtherName`)
) ENGINE=InnoDB AUTO_INCREMENT=55891 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_personalinfoshist`
--

DROP TABLE IF EXISTS `ef_personalinfoshist`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_personalinfoshist` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FormYear` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `serviceNumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `rankId` int DEFAULT NULL,
  `formNumber` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Surname` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `OtherName` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Title` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Rank` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Sex` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `MaritalStatus` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Passport` blob,
  `NokPassport` blob,
  `AltNokPassport` blob,
  `Birthdate` datetime DEFAULT NULL,
  `religion` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `gsm_number` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `gsm_number2` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `email` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `home_address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `AccountName` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Bankcode` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `bankbranch` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `BankACNumber` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `pfacode` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `specialisation` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `command` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `branch` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `ship` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `exittype` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `DateEmpl` datetime DEFAULT NULL,
  `advanceDate` datetime DEFAULT NULL,
  `DateLeft` datetime DEFAULT NULL,
  `seniorityDate` datetime DEFAULT NULL,
  `runoutDate` datetime DEFAULT NULL,
  `nok_phone12` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_phone22` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `AddressofAcommodation` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `AcommodationStatus` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `yearOfPromotion` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `expirationOfEngagementDate` datetime DEFAULT NULL,
  `StateofOrigin` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `LocalGovt` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `TaxCode` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_relation` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_phone` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_email` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_nationalId` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_name` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_address2` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_relation2` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_phone2` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_email2` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_nationalId2` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `nok_name2` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `sp_name` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `sp_phone` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `sp_phone2` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `sp_email` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `chid_name` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `chid_name2` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `chid_name3` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `chid_name4` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `entry_mode` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Status` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `taxed` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `gradelevel` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `gradetype` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `entitlement` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `town` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `accomm_type` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `GBC` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `GBC_Number` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `aircrew_allow` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `pilot_allow` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `shift_duty_allow` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `hazard_allow` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `rent_subsidy` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `SBC_allow` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `special_forces_allow` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `other_allow` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `other_allowspecify` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NSITFcode` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NHFcode` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `FGSHLS_loan` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `car_loan` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `welfare_loan` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NNNCS_loan` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NNMFBL_loan` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `PPCFS_loan` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Anyother_Loan` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NSITFcodeYear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NHFcodeYear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `FGSHLS_loanYear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `car_loanYear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `welfare_loanYear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NNNCS_loanYear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NNMFBL_loanYear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `PPCFS_loanYear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Anyother_LoanYear` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `classes` int DEFAULT NULL,
  `div_off_name` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `div_off_rank` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `div_off_svcno` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `div_off_date` datetime DEFAULT NULL,
  `hod_name` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `hod_rank` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `hod_svcno` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `hod_date` datetime DEFAULT NULL,
  `cdr_name` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `cdr_rank` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `cdr_svcno` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `cdr_date` datetime DEFAULT NULL,
  `qualification` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `division` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `payrollclass` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `emolumentform` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `createdby` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `datecreated` datetime DEFAULT NULL,
  `dateModify` datetime DEFAULT NULL,
  `dateVerify` datetime DEFAULT NULL,
  `verifyBy` datetime DEFAULT NULL,
  `dateconfirmed` datetime DEFAULT NULL,
  `confirmedBy` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `appointment` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `upload` tinyint(1) DEFAULT NULL,
  `NIN` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fo_date` datetime DEFAULT NULL,
  `fo_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fo_rank` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fo_svcno` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `idx_hist_svcno` (`serviceNumber`),
  KEY `idx_hist_year` (`FormYear`),
  KEY `idx_hist_svcno_year` (`serviceNumber`,`FormYear`)
) ENGINE=InnoDB AUTO_INCREMENT=15740 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_ranks`
--

DROP TABLE IF EXISTS `ef_ranks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_ranks` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `rankName` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `rankType` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_relationships`
--

DROP TABLE IF EXISTS `ef_relationships`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_relationships` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `description` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_rolemenus`
--

DROP TABLE IF EXISTS `ef_rolemenus`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_rolemenus` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `MenuId` int NOT NULL,
  `RoleId` int NOT NULL,
  `IsActive` tinyint(1) NOT NULL,
  `CreatedOn` datetime NOT NULL,
  `UpdatedOn` datetime NOT NULL,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=48 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_settings`
--

DROP TABLE IF EXISTS `ef_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_settings` (
  `setting_key` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `setting_value` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `updated_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_ships`
--

DROP TABLE IF EXISTS `ef_ships`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_ships` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `shipName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `LandSea` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `commandid` int NOT NULL,
  `openship` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`Id`),
  KEY `fk_ship_command` (`commandid`),
  CONSTRAINT `ef_ships_ibfk_1` FOREIGN KEY (`commandid`) REFERENCES `ef_commands` (`Id`),
  CONSTRAINT `fk_ship_command` FOREIGN KEY (`commandid`) REFERENCES `ef_commands` (`Id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=422 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_sms_batches`
--

DROP TABLE IF EXISTS `ef_sms_batches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_sms_batches` (
  `id` int NOT NULL AUTO_INCREMENT,
  `purpose` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'NOT_FILLED',
  `is_test` tinyint(1) NOT NULL DEFAULT '0',
  `formtype` varchar(16) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ship` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `message_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sms_count` int NOT NULL DEFAULT '1',
  `sender_id` varchar(11) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `channel` varchar(16) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `total_count` int NOT NULL DEFAULT '0',
  `sent_count` int NOT NULL DEFAULT '0',
  `failed_count` int NOT NULL DEFAULT '0',
  `skipped_count` int NOT NULL DEFAULT '0',
  `status` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `last_error` text COLLATE utf8mb4_unicode_ci,
  `created_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `completed_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sms_batch_hash` (`message_hash`),
  KEY `idx_sms_batch_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_sms_recipients`
--

DROP TABLE IF EXISTS `ef_sms_recipients`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_sms_recipients` (
  `id` int NOT NULL AUTO_INCREMENT,
  `batch_id` int NOT NULL,
  `service_no` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `full_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ship` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payrollclass` varchar(5) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone_raw` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(16) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `message_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sms_rcpt_batch_status` (`batch_id`,`status`),
  KEY `idx_sms_rcpt_service` (`service_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_specialisationareas`
--

DROP TABLE IF EXISTS `ef_specialisationareas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_specialisationareas` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `specName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=71 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_spouse`
--

DROP TABLE IF EXISTS `ef_spouse`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_spouse` (
  `id` int NOT NULL AUTO_INCREMENT,
  `service_no` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone1` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone2` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_spouse_person` (`service_no`),
  KEY `idx_spouse_svc` (`service_no`),
  CONSTRAINT `fk_spouse_person` FOREIGN KEY (`service_no`) REFERENCES `ef_personalinfos` (`serviceNumber`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=22626 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Spouse details per personnel';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_states`
--

DROP TABLE IF EXISTS `ef_states`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_states` (
  `StateId` int NOT NULL AUTO_INCREMENT,
  `Name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Code` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `geozoneid` int NOT NULL,
  `CountryId` int NOT NULL,
  PRIMARY KEY (`StateId`)
) ENGINE=InnoDB AUTO_INCREMENT=38 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_tickets`
--

DROP TABLE IF EXISTS `ef_tickets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_tickets` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ship` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `email` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `phone` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `subject` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('open','responded','closed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
  `response` text COLLATE utf8mb4_unicode_ci,
  `responded_by` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `responded_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_id` (`user_id`),
  KEY `idx_status` (`status`),
  KEY `idx_created` (`created_at` DESC)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ef_user_roles`
--

DROP TABLE IF EXISTS `ef_user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ef_user_roles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Service number — matches ef_personalinfos.serviceNumber',
  `role` enum('DO','FO','CPO','EMOL_ADMIN') COLLATE utf8mb4_unicode_ci NOT NULL,
  `admin_role_id` int DEFAULT NULL COMMENT 'FK → ef_admin_roles.id for custom role assignments',
  `scope_type` enum('SHIP','COMMAND','GLOBAL') COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'SHIP=scoped to one ship, COMMAND=scoped to one command, GLOBAL=all',
  `scope_value` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Ship name or command code when scope_type is SHIP or COMMAND',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `assigned_by` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Service number of the EMOL_ADMIN who made this assignment',
  `assigned_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `revoked_at` datetime DEFAULT NULL,
  `revoked_by` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_role_scope` (`user_id`,`role`,`scope_value`),
  KEY `idx_ur_user_id` (`user_id`),
  KEY `idx_ur_role` (`role`),
  KEY `idx_ur_active` (`is_active`),
  KEY `idx_ur_scope` (`scope_type`,`scope_value`),
  KEY `idx_ur_admin_role` (`admin_role_id`)
) ENGINE=InnoDB AUTO_INCREMENT=33240 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Elevated emolument role assignments per personnel';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `entrymode`
--

DROP TABLE IF EXISTS `entrymode`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `entrymode` (
  `id` int NOT NULL,
  `entrymode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entryname` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entrycode` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `geozone`
--

DROP TABLE IF EXISTS `geozone`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `geozone` (
  `geocode` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `geoname` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`geoname`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `hr_employees`
--

DROP TABLE IF EXISTS `hr_employees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `hr_employees` (
  `Empl_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Surname` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `OtherName` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Title` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TITLEDESC` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Sex` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `JobClass` varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Jobtitle` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaritalStatus` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Factory` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Location` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Birthdate` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DateEmpl` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DateLeft` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TELEPHONE` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `HOMEADDR` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_name` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Bankcode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankbranch` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BankACNumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `InternalACNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `StateofOrigin` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `LocalGovt` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TaxCode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NSITFcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NHFcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `seniorno` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `command` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_addr` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language1` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency1` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language2` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency2` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language3` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency3` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Country` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Height` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Weight` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BloodGroup` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Genotype` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entry_mode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Status` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datepmted` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateconfirmed` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `taxed` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradelevel` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradetype` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entitlement` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `town` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT CURRENT_TIMESTAMP,
  `nok_relation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `specialisation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `accomm_type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `qual_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sp_qual_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rent_subsidy` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `instruction_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `command_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `award` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payrollclass` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pfacode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `state` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `emolumentform` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateadded` datetime DEFAULT CURRENT_TIMESTAMP,
  `exittype` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gsm_number` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nokphone` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `religion` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `passport` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `token` text COLLATE utf8mb4_unicode_ci COMMENT 'Current JWT — cleared on logout, replaced on new login',
  `password` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Unified password — initial value is BankACNumber',
  `password_changed_at` datetime DEFAULT NULL COMMENT 'Set when user changes from default password',
  `force_change` tinyint(1) DEFAULT '1' COMMENT '1 = must change password on next login',
  `storage_used_bytes` bigint DEFAULT '0',
  `storage_quota_bytes` bigint DEFAULT '524288000',
  `reset_hash` char(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reset_expires_at` datetime DEFAULT NULL,
  PRIMARY KEY (`Empl_ID`),
  KEY `idx_hr_employees_empl_id` (`Empl_ID`),
  KEY `idx_hr_employees_dateleft` (`DateLeft`),
  KEY `idx_hr_employees_exittype` (`exittype`),
  KEY `idx_dateleft_payroll` (`payrollclass`,`DateLeft`,`exittype`),
  KEY `idx_surname` (`Surname`),
  KEY `idx_othername` (`OtherName`),
  KEY `idx_hr_password` (`Empl_ID`),
  KEY `idx_hr_empl_id_token` (`Empl_ID`),
  KEY `idx_hr_employees_reset_hash` (`reset_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `mail_attachment_downloads`
--

DROP TABLE IF EXISTS `mail_attachment_downloads`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mail_attachment_downloads` (
  `id` int NOT NULL AUTO_INCREMENT,
  `attachment_id` int NOT NULL,
  `user_id` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `downloaded_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_user_attachment` (`attachment_id`,`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `mail_attachments`
--

DROP TABLE IF EXISTS `mail_attachments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mail_attachments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `mail_id` int DEFAULT NULL,
  `temp_token` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `filename` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `stored_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mime_type` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_size` int NOT NULL,
  `uploaded_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `content_hash` char(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_duplicate` tinyint(1) DEFAULT '0',
  `original_attachment_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `temp_token` (`temp_token`),
  KEY `idx_mail_id` (`mail_id`),
  KEY `idx_temp_token` (`temp_token`),
  KEY `idx_uploaded_by` (`uploaded_by`),
  CONSTRAINT `mail_attachments_ibfk_1` FOREIGN KEY (`mail_id`) REFERENCES `user_mails` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `menu_items`
--

DROP TABLE IF EXISTS `menu_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `menu_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `menu_key` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Matches data-section or data-menu attribute',
  `menu_name` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `parent_id` int DEFAULT NULL COMMENT 'For nested menus',
  `menu_order` int DEFAULT '0',
  `menu_type` enum('menu','item','submenu') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'item',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `menu_key` (`menu_key`),
  KEY `idx_parent` (`parent_id`),
  KEY `idx_menu_key` (`menu_key`)
) ENGINE=InnoDB AUTO_INCREMENT=88 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `migrations`
--

DROP TABLE IF EXISTS `migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `migrations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `batch` int NOT NULL,
  `executed_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`),
  KEY `idx_name` (`name`),
  KEY `idx_batch` (`batch`)
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `nextofkin`
--

DROP TABLE IF EXISTS `nextofkin`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `nextofkin` (
  `nok_id` int NOT NULL AUTO_INCREMENT,
  `Empl_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `FirstName` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `LastName` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `RShipcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `FullAddress` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `MobileNumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `HomeNumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `EmailAddress` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PlaceOfWork` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NextofkinType` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  `CreatedDate` datetime DEFAULT CURRENT_TIMESTAMP,
  `CreatedBy` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ModifiedDate` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  `ModifiedBy` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateofbirth` date DEFAULT NULL,
  PRIMARY KEY (`nok_id`),
  KEY `idx_nok_empl` (`Empl_ID`),
  KEY `idx_nok_active` (`IsActive`),
  KEY `idx_nok_type` (`NextofkinType`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_bank`
--

DROP TABLE IF EXISTS `py_bank`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_bank` (
  `bankcode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `branchcode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `bankname` varchar(35) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `branchname` varchar(35) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CompanyAcctNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ContactMgrAccountant` varchar(25) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `remarks` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `telephone` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `cbn_code` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cbn_branch` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`bankcode`,`branchcode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_bankcpo`
--

DROP TABLE IF EXISTS `py_bankcpo`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_bankcpo` (
  `bankcode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `branchcode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `bankname` varchar(35) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `branchname` varchar(35) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CompanyAcctNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ContactMgrAccountant` varchar(25) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `remarks` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `telephone` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `cbn_code` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cbn_branch` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_calculation`
--

DROP TABLE IF EXISTS `py_calculation`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_calculation` (
  `his_empno` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `amtthismth` decimal(19,4) DEFAULT NULL,
  `totamtpayable` decimal(19,4) DEFAULT NULL,
  `totpaidtodate` decimal(19,4) DEFAULT NULL,
  `his_balance` decimal(19,4) DEFAULT NULL,
  `Initialloan` decimal(19,4) DEFAULT NULL,
  `hisvar` decimal(19,4) DEFAULT NULL,
  `payindic` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nmth` smallint DEFAULT NULL,
  `month1` decimal(19,4) DEFAULT NULL,
  `month2` decimal(19,4) DEFAULT NULL,
  `month3` decimal(19,4) DEFAULT NULL,
  `month4` decimal(19,4) DEFAULT NULL,
  `month5` decimal(19,4) DEFAULT NULL,
  `month6` decimal(19,4) DEFAULT NULL,
  `month7` decimal(19,4) DEFAULT NULL,
  `month8` decimal(19,4) DEFAULT NULL,
  `month9` decimal(19,4) DEFAULT NULL,
  `month10` decimal(19,4) DEFAULT NULL,
  `month11` decimal(19,4) DEFAULT NULL,
  `month12` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `loan1` decimal(19,4) DEFAULT NULL,
  `loan2` decimal(19,4) DEFAULT NULL,
  `loan3` decimal(19,4) DEFAULT NULL,
  `loan4` decimal(19,4) DEFAULT NULL,
  `loan5` decimal(19,4) DEFAULT NULL,
  `loan6` decimal(19,4) DEFAULT NULL,
  `loan7` decimal(19,4) DEFAULT NULL,
  `loan8` decimal(19,4) DEFAULT NULL,
  `loan9` decimal(19,4) DEFAULT NULL,
  `loan10` decimal(19,4) DEFAULT NULL,
  `loan11` decimal(19,4) DEFAULT NULL,
  `loan12` decimal(19,4) DEFAULT NULL,
  KEY `idx_empno_type` (`his_empno`,`his_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_country`
--

DROP TABLE IF EXISTS `py_country`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_country` (
  `countrycode` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Countryname` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Capital` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `continent` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tel_code` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `oflang1` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `oflang2` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `oflang3` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_created` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`countrycode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_cumulated`
--

DROP TABLE IF EXISTS `py_cumulated`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_cumulated` (
  `EmpL_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `procmth` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `taxabletodate` decimal(19,4) DEFAULT NULL,
  `taxtodate` decimal(19,4) DEFAULT NULL,
  `taxmth` decimal(19,4) DEFAULT NULL,
  `grossmth` decimal(19,4) DEFAULT NULL,
  `grosstodate` decimal(19,4) DEFAULT NULL,
  `netmth` decimal(19,4) DEFAULT NULL,
  `nettodate` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_department`
--

DROP TABLE IF EXISTS `py_department`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_department` (
  `factcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `deptcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `factname` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `deptname` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `coordcode` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `manager` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `hod` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acct` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `misc1` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `misc2` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `misc3` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `AddressCode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  PRIMARY KEY (`factcode`,`deptcode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_documentation`
--

DROP TABLE IF EXISTS `py_documentation`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_documentation` (
  `id` int NOT NULL AUTO_INCREMENT,
  `doc_numb` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `doc_year` varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `doc_month` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `doc_ref` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `doc_remark` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` date DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=115 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_elementtype`
--

DROP TABLE IF EXISTS `py_elementtype`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_elementtype` (
  `PaymentType` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `elmDesc` varchar(35) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Ledger` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `perc` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `std` decimal(19,4) DEFAULT NULL,
  `maxi` decimal(18,0) DEFAULT NULL,
  `bpay` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `yearend` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Status` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dependence` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payfreq` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pmonth` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `freetax` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `ipis` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`PaymentType`),
  KEY `idx_elementtype_payment` (`PaymentType`),
  KEY `idx_elementtype_payfreq` (`payfreq`,`pmonth`),
  KEY `idx_elementtype_lookup` (`PaymentType`,`Status`,`bpay`),
  KEY `idx_elementtype_depend` (`dependence`,`perc`,`std`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_emplhistory`
--

DROP TABLE IF EXISTS `py_emplhistory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_emplhistory` (
  `period` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Empl_ID` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Surname` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `OtherName` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Title` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TITLEDESC` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Sex` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `JobClass` varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Jobtitle` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaritalStatus` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Factory` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Location` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Birthdate` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DateEmpl` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DateLeft` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TELEPHONE` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `HOMEADDR` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_name` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Bankcode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankbranch` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BankACNumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `InternalACNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `StateofOrigin` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `LocalGovt` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TaxCode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NSITFcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NHFcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `seniorno` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `command` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_addr` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language1` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency1` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language2` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency2` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language3` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency3` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Country` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Height` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Weight` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BloodGroup` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Genotype` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entry_mode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Status` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datepmted` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateconfirmed` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `taxed` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradelevel` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradetype` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entitlement` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `town` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `nok_relation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `specialisation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `accomm_type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `qual_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sp_qual_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rent_subsidy` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `instruction_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `command_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `award` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payrollclass` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pfacode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `state` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `emolumentform` char(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateadded` datetime DEFAULT NULL,
  `exittype` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  KEY `idx_py_emplhistory_period` (`period`),
  KEY `idx_py_emplhistory_empl_id` (`Empl_ID`),
  KEY `idx_py_emplhistory_empl_period` (`Empl_ID`,`period`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_exclusivetype`
--

DROP TABLE IF EXISTS `py_exclusivetype`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_exclusivetype` (
  `typeH` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `typeL` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `typehdesc` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `typeldesc` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  KEY `idx_exclusivetype_types` (`typeH`,`typeL`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_exittype`
--

DROP TABLE IF EXISTS `py_exittype`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_exittype` (
  `Name` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Description` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`Name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_functiontype`
--

DROP TABLE IF EXISTS `py_functiontype`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_functiontype` (
  `funct` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `functdesc` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_gradelevel`
--

DROP TABLE IF EXISTS `py_gradelevel`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_gradelevel` (
  `grade_no` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `grade_desc` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `No` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`grade_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_header`
--

DROP TABLE IF EXISTS `py_header`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_header` (
  `EmpL_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `effdate` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nomth` smallint DEFAULT NULL,
  `amtad` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ind` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  KEY `idx_header_empid` (`EmpL_ID`),
  KEY `idx_empl_id` (`EmpL_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_inputhistory`
--

DROP TABLE IF EXISTS `py_inputhistory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_inputhistory` (
  `pay_period` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Empl_ID` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mak1` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amtp` decimal(18,2) DEFAULT '0.00',
  `mak2` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amt` decimal(18,2) DEFAULT '0.00',
  `amtad` decimal(18,2) DEFAULT '0.00',
  `amttd` decimal(18,2) DEFAULT '0.00',
  `payind` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nomth` int DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT CURRENT_TIMESTAMP,
  `batchName` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`pay_period`,`Empl_ID`,`type`),
  UNIQUE KEY `uk_period_empno_type` (`pay_period`,`Empl_ID`,`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_ipis_payhistory`
--

DROP TABLE IF EXISTS `py_ipis_payhistory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_ipis_payhistory` (
  `numb` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `period` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `bpc` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `bpa` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bp` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpm` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `Type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`period`,`numb`,`Type`),
  KEY `idx_py_ipis_payhistory_numb` (`numb`),
  KEY `idx_py_ipis_payhistory_period` (`period`),
  KEY `idx_py_ipis_payhistory_type` (`Type`),
  KEY `idx_py_ipis_payhistory_numb_period_type` (`numb`,`period`,`Type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_maritalstatus`
--

DROP TABLE IF EXISTS `py_maritalstatus`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_maritalstatus` (
  `MaritalCode` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaritalStatus` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_created` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaritalCode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_mastercum`
--

DROP TABLE IF EXISTS `py_mastercum`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_mastercum` (
  `his_Empno` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` smallint NOT NULL,
  `his_taxfreepaytodate` decimal(18,2) DEFAULT NULL,
  `his_taxabletodate` decimal(18,2) DEFAULT NULL,
  `his_taxtodate` decimal(18,2) DEFAULT NULL,
  `his_taxmth` decimal(18,2) DEFAULT NULL,
  `his_grossmth` decimal(18,2) DEFAULT NULL,
  `his_grosstodate` decimal(18,2) DEFAULT NULL,
  `his_netmth` decimal(18,2) DEFAULT NULL,
  `his_nettodate` decimal(18,2) DEFAULT NULL,
  `his_over` decimal(18,2) DEFAULT NULL,
  `his_roundup` decimal(18,2) DEFAULT NULL,
  `his_lastpay` decimal(18,2) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` date DEFAULT NULL,
  `bankcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankbranch` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankacnumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`his_Empno`,`his_type`),
  KEY `idx_empno_month` (`his_Empno`,`his_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_masterope`
--

DROP TABLE IF EXISTS `py_masterope`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_masterope` (
  `his_Empno` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_htodate` date DEFAULT NULL,
  `his_hdone1` decimal(18,2) DEFAULT NULL,
  `his_sdone1` decimal(18,2) DEFAULT NULL,
  `his_rdone1` decimal(18,2) DEFAULT NULL,
  `his_hdone2` decimal(18,2) DEFAULT NULL,
  `his_sdone2` decimal(18,2) DEFAULT NULL,
  `his_rdone2` decimal(18,2) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`his_Empno`,`his_type`),
  UNIQUE KEY `uk_empno_type` (`his_Empno`,`his_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_masterover`
--

DROP TABLE IF EXISTS `py_masterover`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_masterover` (
  `his_Empno` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_ord` float DEFAULT NULL,
  `his_sat` float DEFAULT NULL,
  `his_sun` float DEFAULT NULL,
  `his_pub` float DEFAULT NULL,
  `his_todate` float DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` date DEFAULT NULL,
  PRIMARY KEY (`his_Empno`,`his_type`),
  UNIQUE KEY `uk_empno_type` (`his_Empno`,`his_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_masterpayded`
--

DROP TABLE IF EXISTS `py_masterpayded`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_masterpayded` (
  `his_Empno` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `amtthismth` decimal(18,3) DEFAULT NULL,
  `totamtpayable` decimal(18,3) DEFAULT NULL,
  `totpaidtodate` decimal(18,3) DEFAULT NULL,
  `his_balance` decimal(18,2) DEFAULT NULL,
  `Initialloan` decimal(18,2) DEFAULT NULL,
  `hisvar` decimal(18,2) DEFAULT NULL,
  `payindic` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nmth` decimal(18,2) DEFAULT NULL,
  `month1` decimal(18,2) DEFAULT NULL,
  `month2` decimal(18,2) DEFAULT NULL,
  `month3` decimal(18,2) DEFAULT NULL,
  `month4` decimal(18,2) DEFAULT NULL,
  `month5` decimal(18,2) DEFAULT NULL,
  `month6` decimal(18,2) DEFAULT NULL,
  `month7` decimal(18,2) DEFAULT NULL,
  `month8` decimal(18,2) DEFAULT NULL,
  `month9` decimal(18,2) DEFAULT NULL,
  `month10` decimal(18,2) DEFAULT NULL,
  `month11` decimal(18,2) DEFAULT NULL,
  `month12` decimal(18,2) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` date DEFAULT NULL,
  `loan1` decimal(18,2) DEFAULT NULL,
  `loan2` decimal(18,2) DEFAULT NULL,
  `loan3` decimal(18,2) DEFAULT NULL,
  `loan4` decimal(18,2) DEFAULT NULL,
  `loan5` decimal(18,2) DEFAULT NULL,
  `loan6` decimal(18,2) DEFAULT NULL,
  `loan7` decimal(18,2) DEFAULT NULL,
  `loan8` decimal(18,2) DEFAULT NULL,
  `loan9` decimal(18,2) DEFAULT NULL,
  `loan10` decimal(18,2) DEFAULT NULL,
  `loan11` decimal(18,2) DEFAULT NULL,
  `loan12` decimal(18,2) DEFAULT NULL,
  PRIMARY KEY (`his_Empno`,`his_type`),
  KEY `idx_masterpayded_empno_payind` (`his_Empno`,`payindic`),
  KEY `idx_masterpayded_amount` (`his_Empno`,`his_type`,`totamtpayable`),
  KEY `idx_masterpayded_type_amount` (`his_type`,`amtthismth`),
  KEY `idx_empno_type` (`his_Empno`,`his_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_monthend`
--

DROP TABLE IF EXISTS `py_monthend`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_monthend` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `employees_processed` int DEFAULT NULL,
  `records_processed` int DEFAULT NULL,
  `process_year` int DEFAULT NULL,
  `process_month` tinyint DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_navalcommand`
--

DROP TABLE IF EXISTS `py_navalcommand`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_navalcommand` (
  `navalcmd` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`navalcmd`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_oneoffhistory`
--

DROP TABLE IF EXISTS `py_oneoffhistory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_oneoffhistory` (
  `his_period` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `his_empno` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `his_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `his_amount` decimal(19,4) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_oneoffrank`
--

DROP TABLE IF EXISTS `py_oneoffrank`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_oneoffrank` (
  `one_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `one_amount01` decimal(19,4) DEFAULT NULL,
  `one_amount02` decimal(19,4) DEFAULT NULL,
  `one_amount03` decimal(19,4) DEFAULT NULL,
  `one_amount04` decimal(19,4) DEFAULT NULL,
  `one_amount05` decimal(19,4) DEFAULT NULL,
  `one_amount06` decimal(19,4) DEFAULT NULL,
  `one_amount07` decimal(19,4) DEFAULT NULL,
  `one_amount08` decimal(19,4) DEFAULT NULL,
  `one_amount09` decimal(19,4) DEFAULT NULL,
  `one_amount10` decimal(19,4) DEFAULT NULL,
  `one_amount11` decimal(19,4) DEFAULT NULL,
  `one_amount12` decimal(19,4) DEFAULT NULL,
  `one_amount13` decimal(19,4) DEFAULT NULL,
  `one_amount14` decimal(19,4) DEFAULT NULL,
  `one_amount15` decimal(19,4) DEFAULT NULL,
  `one_amount16` decimal(19,4) DEFAULT NULL,
  `one_amount17` decimal(19,4) DEFAULT NULL,
  `one_amount18` decimal(19,4) DEFAULT NULL,
  `one_amount19` decimal(19,4) DEFAULT NULL,
  `one_amount20` decimal(19,4) DEFAULT NULL,
  `one_amount21` decimal(19,4) DEFAULT NULL,
  `one_amount22` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_oneofftype`
--

DROP TABLE IF EXISTS `py_oneofftype`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_oneofftype` (
  `one_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `one_perc` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `one_std` decimal(19,4) DEFAULT NULL,
  `one_maxi` decimal(18,0) DEFAULT NULL,
  `one_bpay` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `one_depend` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_operative`
--

DROP TABLE IF EXISTS `py_operative`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_operative` (
  `Empl_id` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `htodate` decimal(18,0) DEFAULT NULL,
  `hdone1` decimal(18,0) DEFAULT NULL,
  `hdone2` decimal(18,0) DEFAULT NULL,
  `sdone1` decimal(18,0) DEFAULT NULL,
  `sdone2` decimal(18,0) DEFAULT NULL,
  `rdone1` decimal(18,0) DEFAULT NULL,
  `rdone2` decimal(18,0) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  KEY `idx_operative_emptype` (`Empl_id`,`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_overtime`
--

DROP TABLE IF EXISTS `py_overtime`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_overtime` (
  `Empl_id` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ord` decimal(19,4) DEFAULT NULL,
  `sat` decimal(19,4) DEFAULT NULL,
  `sun` decimal(19,4) DEFAULT NULL,
  `pub` decimal(19,4) DEFAULT NULL,
  `todate` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  PRIMARY KEY (`Empl_id`,`type`),
  KEY `idx_overtime_emptype` (`Empl_id`,`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_payded`
--

DROP TABLE IF EXISTS `py_payded`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_payded` (
  `Empl_ID` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mak1` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amtp` decimal(19,4) DEFAULT NULL,
  `mak2` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amt` decimal(19,4) DEFAULT NULL,
  `amtad` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amttd` decimal(19,4) DEFAULT NULL,
  `payind` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nomth` smallint DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `batchName` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `verifiedby` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateverified` datetime DEFAULT NULL,
  KEY `idx_payded_emptype` (`Empl_ID`,`type`),
  KEY `idx_py_payded_verifiedby` (`verifiedby`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_paydesc`
--

DROP TABLE IF EXISTS `py_paydesc`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_paydesc` (
  `paycode` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `paydesc` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_payhistory`
--

DROP TABLE IF EXISTS `py_payhistory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_payhistory` (
  `his_empno` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Employee Number',
  `his_year` smallint NOT NULL COMMENT 'Payroll Year',
  `his_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Payment/Deduction Type Code',
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'User who created record',
  `datecreated` datetime DEFAULT CURRENT_TIMESTAMP COMMENT 'Record creation date',
  `modifiedby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'User who last modified record',
  `datemodified` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP COMMENT 'Last modification date',
  `amtthismth1` decimal(19,4) DEFAULT '0.0000' COMMENT 'Amount this month - Jan',
  `totamtpayable1` decimal(19,4) DEFAULT '0.0000' COMMENT 'Total amount payable - Jan',
  `totpaidtodate1` decimal(19,4) DEFAULT '0.0000' COMMENT 'Total paid to date - Jan',
  `Initialloan1` decimal(19,4) DEFAULT '0.0000' COMMENT 'Initial loan amount - Jan',
  `payindic1` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Payment indicator - Jan',
  `nmth1` int DEFAULT '0' COMMENT 'Number of months - Jan',
  `loan1` decimal(19,4) DEFAULT '0.0000' COMMENT 'Loan balance - Jan',
  `bankcode1` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank code - Jan',
  `bankbranch1` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank branch - Jan',
  `bankacnumber1` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - Jan',
  `amtthismth2` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable2` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate2` decimal(19,4) DEFAULT '0.0000',
  `Initialloan2` decimal(19,4) DEFAULT '0.0000',
  `payindic2` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth2` int DEFAULT '0',
  `loan2` decimal(19,4) DEFAULT '0.0000',
  `bankcode2` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch2` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber2` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - Feb',
  `amtthismth3` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable3` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate3` decimal(19,4) DEFAULT '0.0000',
  `Initialloan3` decimal(19,4) DEFAULT '0.0000',
  `payindic3` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth3` int DEFAULT '0',
  `loan3` decimal(19,4) DEFAULT '0.0000',
  `bankcode3` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch3` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber3` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - March',
  `amtthismth4` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable4` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate4` decimal(19,4) DEFAULT '0.0000',
  `Initialloan4` decimal(19,4) DEFAULT '0.0000',
  `payindic4` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth4` int DEFAULT '0',
  `loan4` decimal(19,4) DEFAULT '0.0000',
  `bankcode4` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch4` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber4` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - April',
  `amtthismth5` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable5` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate5` decimal(19,4) DEFAULT '0.0000',
  `Initialloan5` decimal(19,4) DEFAULT '0.0000',
  `payindic5` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth5` int DEFAULT '0',
  `loan5` decimal(19,4) DEFAULT '0.0000',
  `bankcode5` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch5` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber5` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - May',
  `amtthismth6` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable6` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate6` decimal(19,4) DEFAULT '0.0000',
  `Initialloan6` decimal(19,4) DEFAULT '0.0000',
  `payindic6` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth6` int DEFAULT '0',
  `loan6` decimal(19,4) DEFAULT '0.0000',
  `bankcode6` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch6` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber6` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - June',
  `amtthismth7` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable7` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate7` decimal(19,4) DEFAULT '0.0000',
  `Initialloan7` decimal(19,4) DEFAULT '0.0000',
  `payindic7` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth7` int DEFAULT '0',
  `loan7` decimal(19,4) DEFAULT '0.0000',
  `bankcode7` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch7` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber7` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - July',
  `amtthismth8` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable8` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate8` decimal(19,4) DEFAULT '0.0000',
  `Initialloan8` decimal(19,4) DEFAULT '0.0000',
  `payindic8` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth8` int DEFAULT '0',
  `loan8` decimal(19,4) DEFAULT '0.0000',
  `bankcode8` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch8` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber8` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - Aug',
  `amtthismth9` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable9` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate9` decimal(19,4) DEFAULT '0.0000',
  `Initialloan9` decimal(19,4) DEFAULT '0.0000',
  `payindic9` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth9` int DEFAULT '0',
  `loan9` decimal(19,4) DEFAULT '0.0000',
  `bankcode9` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch9` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber9` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - Sept',
  `amtthismth10` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable10` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate10` decimal(19,4) DEFAULT '0.0000',
  `Initialloan10` decimal(19,4) DEFAULT '0.0000',
  `payindic10` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth10` int DEFAULT '0',
  `loan10` decimal(19,4) DEFAULT '0.0000',
  `bankcode10` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch10` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber10` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - Oct',
  `amtthismth11` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable11` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate11` decimal(19,4) DEFAULT '0.0000',
  `Initialloan11` decimal(19,4) DEFAULT '0.0000',
  `payindic11` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth11` int DEFAULT '0',
  `loan11` decimal(19,4) DEFAULT '0.0000',
  `bankcode11` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch11` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber11` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - Nov',
  `amtthismth12` decimal(19,4) DEFAULT '0.0000',
  `totamtpayable12` decimal(19,4) DEFAULT '0.0000',
  `totpaidtodate12` decimal(19,4) DEFAULT '0.0000',
  `Initialloan12` decimal(19,4) DEFAULT '0.0000',
  `payindic12` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `nmth12` int DEFAULT '0',
  `loan12` decimal(19,4) DEFAULT '0.0000',
  `bankcode12` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankbranch12` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bankacnumber12` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '' COMMENT 'Bank account number - Dec',
  PRIMARY KEY (`his_empno`,`his_year`,`his_type`),
  KEY `idx_py_payhistory_year` (`his_year`),
  KEY `idx_py_payhistory_type` (`his_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Payroll History - Stores monthly payroll data for each employee by year';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_payind`
--

DROP TABLE IF EXISTS `py_payind`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_payind` (
  `ind` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `inddesc` varchar(17) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_payperrank`
--

DROP TABLE IF EXISTS `py_payperrank`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_payperrank` (
  `one_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `one_amount01` decimal(19,4) DEFAULT NULL,
  `one_amount02` decimal(19,4) DEFAULT NULL,
  `one_amount03` decimal(19,4) DEFAULT NULL,
  `one_amount04` decimal(19,4) DEFAULT NULL,
  `one_amount05` decimal(19,4) DEFAULT NULL,
  `one_amount06` decimal(19,4) DEFAULT NULL,
  `one_amount07` decimal(19,4) DEFAULT NULL,
  `one_amount08` decimal(19,4) DEFAULT NULL,
  `one_amount09` decimal(19,4) DEFAULT NULL,
  `one_amount10` decimal(19,4) DEFAULT NULL,
  `one_amount11` decimal(19,4) DEFAULT NULL,
  `one_amount12` decimal(19,4) DEFAULT NULL,
  `one_amount13` decimal(19,4) DEFAULT NULL,
  `one_amount14` decimal(19,4) DEFAULT NULL,
  `one_amount15` decimal(19,4) DEFAULT NULL,
  `one_amount16` decimal(19,4) DEFAULT NULL,
  `one_amount17` decimal(19,4) DEFAULT NULL,
  `one_amount18` decimal(19,4) DEFAULT NULL,
  `one_amount19` decimal(19,4) DEFAULT NULL,
  `one_amount20` decimal(19,4) DEFAULT NULL,
  `one_amount21` decimal(19,4) DEFAULT NULL,
  `one_amount22` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`one_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_payrollclass`
--

DROP TABLE IF EXISTS `py_payrollclass`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_payrollclass` (
  `classcode` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `classname` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('active','inactive') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'active',
  `dateupdated` datetime DEFAULT NULL,
  `db_name` varchar(45) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`classcode`),
  KEY `idx_payroll_classcode` (`classcode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_paysystem`
--

DROP TABLE IF EXISTS `py_paysystem`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_paysystem` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `comp_code` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `comp_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Address` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `Processyear` int DEFAULT NULL,
  `processmonth` int DEFAULT NULL,
  `datecreated` datetime DEFAULT CURRENT_TIMESTAMP,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `salaryscale` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `retireage` int DEFAULT NULL,
  `hrlink` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `town` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `lg` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `state` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `box` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tel` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `serveraddr` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `serverport` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email_pword` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mthly_tax` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `runtype` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `company_image` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `notes` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`Id`),
  KEY `idx_comp_code` (`comp_code`),
  KEY `idx_processyear` (`Processyear`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_performance_log`
--

DROP TABLE IF EXISTS `py_performance_log`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_performance_log` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `procedure_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `process_year` int DEFAULT NULL,
  `process_month` tinyint DEFAULT NULL,
  `records_processed` int DEFAULT NULL,
  `execution_time_ms` int DEFAULT NULL,
  `started_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `status` enum('SUCCESS','FAILED','PARTIAL') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `error_details` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  KEY `idx_procedure` (`procedure_name`,`process_year`,`process_month`)
) ENGINE=InnoDB AUTO_INCREMENT=24 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_pfa`
--

DROP TABLE IF EXISTS `py_pfa`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_pfa` (
  `pfacode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `pfadesc` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pfapfcname` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pfapfc` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`pfacode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_process_control`
--

DROP TABLE IF EXISTS `py_process_control`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_process_control` (
  `id` int NOT NULL AUTO_INCREMENT,
  `process_year` int NOT NULL,
  `process_month` tinyint NOT NULL,
  `status` enum('PENDING','BACKED_UP','EXTRACTED','UPDATED','CALCULATED','APPROVED','PROCESSED','ROLLED_BACK','NO_RECORDS','FAILED') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'PENDING',
  `phase` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `started_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `started_date` datetime DEFAULT NULL,
  `completed_date` datetime DEFAULT NULL,
  `total_employees` int DEFAULT '0',
  `total_records_processed` int DEFAULT '0',
  `processing_time_seconds` int DEFAULT '0',
  `error_message` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_period` (`process_year`,`process_month`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_process_log`
--

DROP TABLE IF EXISTS `py_process_log`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_process_log` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `module` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `process_year` int DEFAULT NULL,
  `process_month` tinyint DEFAULT NULL,
  `username` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('STARTED','SUCCESS','FAILED') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'STARTED',
  `message` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `started_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `completed_at` datetime DEFAULT NULL,
  `created_at` date DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_relationship`
--

DROP TABLE IF EXISTS `py_relationship`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_relationship` (
  `RShipcode` varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Relationship` varchar(35) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`RShipcode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_religion`
--

DROP TABLE IF EXISTS `py_religion`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_religion` (
  `ReligionCode` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ReligionName` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`ReligionCode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_salarygroup`
--

DROP TABLE IF EXISTS `py_salarygroup`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_salarygroup` (
  `groupcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `effdate` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `lastdate` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `grpdesc` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`groupcode`),
  KEY `idx_effdate` (`effdate`),
  KEY `idx_lastdate` (`lastdate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_salaryrecon`
--

DROP TABLE IF EXISTS `py_salaryrecon`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_salaryrecon` (
  `rectype` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `recdesc` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_salaryscale`
--

DROP TABLE IF EXISTS `py_salaryscale`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_salaryscale` (
  `salcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `saltype` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `grade` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `step1` decimal(19,4) DEFAULT NULL,
  `step2` decimal(19,4) DEFAULT NULL,
  `step3` decimal(19,4) DEFAULT NULL,
  `step4` decimal(19,4) DEFAULT NULL,
  `step5` decimal(19,4) DEFAULT NULL,
  `step6` decimal(19,4) DEFAULT NULL,
  `step7` decimal(19,4) DEFAULT NULL,
  `step8` decimal(19,4) DEFAULT NULL,
  `step9` decimal(19,4) DEFAULT NULL,
  `step10` decimal(19,4) DEFAULT NULL,
  `step11` decimal(19,4) DEFAULT NULL,
  `step12` decimal(19,4) DEFAULT NULL,
  `step13` decimal(19,4) DEFAULT NULL,
  `step14` decimal(19,4) DEFAULT NULL,
  `step15` decimal(19,4) DEFAULT NULL,
  `step16` decimal(19,4) DEFAULT NULL,
  `step17` decimal(19,4) DEFAULT NULL,
  `step18` decimal(19,4) DEFAULT NULL,
  `step19` decimal(19,4) DEFAULT NULL,
  `step20` decimal(19,4) DEFAULT NULL,
  `user` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`salcode`,`saltype`,`grade`),
  KEY `idx_salaryscale_lookup` (`salcode`,`saltype`,`grade`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savcumulated`
--

DROP TABLE IF EXISTS `py_savcumulated`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savcumulated` (
  `EmpL_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `procmth` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `taxabletodate` decimal(19,4) DEFAULT NULL,
  `taxtodate` decimal(19,4) DEFAULT NULL,
  `taxmth` decimal(19,4) DEFAULT NULL,
  `grossmth` decimal(19,4) DEFAULT NULL,
  `grosstodate` decimal(19,4) DEFAULT NULL,
  `netmth` decimal(19,4) DEFAULT NULL,
  `nettodate` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savelement`
--

DROP TABLE IF EXISTS `py_savelement`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savelement` (
  `PaymentType` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `elmDesc` varchar(35) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Ledger` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `perc` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `std` decimal(19,4) DEFAULT NULL,
  `maxi` decimal(18,0) DEFAULT NULL,
  `bpay` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `yearend` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Status` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dependence` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payfreq` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pmonth` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `freetax` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `ipis` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`PaymentType`),
  KEY `idx_elementtype_payment` (`PaymentType`),
  KEY `idx_elementtype_payfreq` (`payfreq`,`pmonth`),
  KEY `idx_elementtype_lookup` (`PaymentType`,`Status`,`bpay`),
  KEY `idx_elementtype_depend` (`dependence`,`perc`,`std`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savheader`
--

DROP TABLE IF EXISTS `py_savheader`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savheader` (
  `EmpL_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `effdate` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nomth` smallint DEFAULT NULL,
  `amtad` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ind` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  KEY `idx_header_empid` (`EmpL_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savmascum`
--

DROP TABLE IF EXISTS `py_savmascum`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savmascum` (
  `his_Empno` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` smallint NOT NULL,
  `his_taxfreepaytodate` decimal(18,2) DEFAULT NULL,
  `his_taxabletodate` decimal(18,2) DEFAULT NULL,
  `his_taxtodate` decimal(18,2) DEFAULT NULL,
  `his_taxmth` decimal(18,2) DEFAULT NULL,
  `his_grossmth` decimal(18,2) DEFAULT NULL,
  `his_grosstodate` decimal(18,2) DEFAULT NULL,
  `his_netmth` decimal(18,2) DEFAULT NULL,
  `his_nettodate` decimal(18,2) DEFAULT NULL,
  `his_over` decimal(18,2) DEFAULT NULL,
  `his_roundup` decimal(18,2) DEFAULT NULL,
  `his_lastpay` decimal(18,2) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` date DEFAULT NULL,
  `bankcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankbranch` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankacnumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`his_Empno`,`his_type`),
  UNIQUE KEY `uk_empno_type` (`his_Empno`,`his_type`),
  KEY `idx_mastercum_empno_type` (`his_Empno`,`his_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savmaspayded`
--

DROP TABLE IF EXISTS `py_savmaspayded`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savmaspayded` (
  `his_Empno` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `amtthismth` decimal(18,3) DEFAULT NULL,
  `totamtpayable` decimal(18,3) DEFAULT NULL,
  `totpaidtodate` decimal(18,3) DEFAULT NULL,
  `his_balance` decimal(18,2) DEFAULT NULL,
  `Initialloan` decimal(18,2) DEFAULT NULL,
  `hisvar` decimal(18,2) DEFAULT NULL,
  `payindic` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nmth` decimal(18,2) DEFAULT NULL,
  `month1` decimal(18,2) DEFAULT NULL,
  `month2` decimal(18,2) DEFAULT NULL,
  `month3` decimal(18,2) DEFAULT NULL,
  `month4` decimal(18,2) DEFAULT NULL,
  `month5` decimal(18,2) DEFAULT NULL,
  `month6` decimal(18,2) DEFAULT NULL,
  `month7` decimal(18,2) DEFAULT NULL,
  `month8` decimal(18,2) DEFAULT NULL,
  `month9` decimal(18,2) DEFAULT NULL,
  `month10` decimal(18,2) DEFAULT NULL,
  `month11` decimal(18,2) DEFAULT NULL,
  `month12` decimal(18,2) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` date DEFAULT NULL,
  `loan1` decimal(18,2) DEFAULT NULL,
  `loan2` decimal(18,2) DEFAULT NULL,
  `loan3` decimal(18,2) DEFAULT NULL,
  `loan4` decimal(18,2) DEFAULT NULL,
  `loan5` decimal(18,2) DEFAULT NULL,
  `loan6` decimal(18,2) DEFAULT NULL,
  `loan7` decimal(18,2) DEFAULT NULL,
  `loan8` decimal(18,2) DEFAULT NULL,
  `loan9` decimal(18,2) DEFAULT NULL,
  `loan10` decimal(18,2) DEFAULT NULL,
  `loan11` decimal(18,2) DEFAULT NULL,
  `loan12` decimal(18,2) DEFAULT NULL,
  PRIMARY KEY (`his_Empno`,`his_type`),
  UNIQUE KEY `uk_empno_type` (`his_Empno`,`his_type`),
  KEY `idx_masterpayded_empno_type` (`his_Empno`,`his_type`),
  KEY `idx_masterpayded_empno_payind` (`his_Empno`,`payindic`),
  KEY `idx_masterpayded_empno` (`his_Empno`),
  KEY `idx_masterpayded_type` (`his_type`),
  KEY `idx_masterpayded_amount` (`his_Empno`,`his_type`,`totamtpayable`),
  KEY `idx_masterpayded_type_amount` (`his_type`,`amtthismth`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savmasterope`
--

DROP TABLE IF EXISTS `py_savmasterope`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savmasterope` (
  `his_Empno` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_htodate` date DEFAULT NULL,
  `his_hdone1` decimal(18,2) DEFAULT NULL,
  `his_sdone1` decimal(18,2) DEFAULT NULL,
  `his_rdone1` decimal(18,2) DEFAULT NULL,
  `his_hdone2` decimal(18,2) DEFAULT NULL,
  `his_sdone2` decimal(18,2) DEFAULT NULL,
  `his_rdone2` decimal(18,2) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`his_Empno`,`his_type`),
  UNIQUE KEY `uk_empno_type` (`his_Empno`,`his_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savmasterover`
--

DROP TABLE IF EXISTS `py_savmasterover`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savmasterover` (
  `his_Empno` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_ord` float DEFAULT NULL,
  `his_sat` float DEFAULT NULL,
  `his_sun` float DEFAULT NULL,
  `his_pub` float DEFAULT NULL,
  `his_todate` float DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` date DEFAULT NULL,
  PRIMARY KEY (`his_Empno`,`his_type`),
  UNIQUE KEY `uk_empno_type` (`his_Empno`,`his_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savoperative`
--

DROP TABLE IF EXISTS `py_savoperative`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savoperative` (
  `Empl_id` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `htodate` decimal(18,0) DEFAULT NULL,
  `hdone1` decimal(18,0) DEFAULT NULL,
  `hdone2` decimal(18,0) DEFAULT NULL,
  `sdone1` decimal(18,0) DEFAULT NULL,
  `sdone2` decimal(18,0) DEFAULT NULL,
  `rdone1` decimal(18,0) DEFAULT NULL,
  `rdone2` decimal(18,0) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  KEY `idx_operative_emptype` (`Empl_id`,`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savovertime`
--

DROP TABLE IF EXISTS `py_savovertime`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savovertime` (
  `Empl_id` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ord` decimal(19,4) DEFAULT NULL,
  `sat` decimal(19,4) DEFAULT NULL,
  `sun` decimal(19,4) DEFAULT NULL,
  `pub` decimal(19,4) DEFAULT NULL,
  `todate` decimal(19,4) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  PRIMARY KEY (`Empl_id`,`type`),
  KEY `idx_overtime_emptype` (`Empl_id`,`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savpayded`
--

DROP TABLE IF EXISTS `py_savpayded`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savpayded` (
  `Empl_ID` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mak1` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amtp` decimal(19,4) DEFAULT NULL,
  `mak2` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amt` decimal(19,4) DEFAULT NULL,
  `amtad` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amttd` decimal(19,4) DEFAULT NULL,
  `payind` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nomth` smallint DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `batchName` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `verifiedby` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateverified` datetime DEFAULT NULL,
  KEY `idx_payded_emptype` (`Empl_ID`,`type`),
  KEY `idx_py_payded_verifiedby` (`verifiedby`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_savstdrate`
--

DROP TABLE IF EXISTS `py_savstdrate`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_savstdrate` (
  `type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `stdfix` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ord` float DEFAULT NULL,
  `sat` float DEFAULT NULL,
  `sun` float DEFAULT NULL,
  `pub` float DEFAULT NULL,
  `shift` float DEFAULT NULL,
  `relay` float DEFAULT NULL,
  `basicpay` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mth` smallint DEFAULT NULL,
  `pmth` smallint DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`type`),
  KEY `idx_stdrate_type` (`type`,`mth`,`ord`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_sex`
--

DROP TABLE IF EXISTS `py_sex`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_sex` (
  `sex_code` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `sex_desc` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`sex_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_specialisationarea`
--

DROP TABLE IF EXISTS `py_specialisationarea`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_specialisationarea` (
  `sp_desc` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`sp_desc`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_status`
--

DROP TABLE IF EXISTS `py_status`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_status` (
  `StatusCode` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `StatusDescrip` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`StatusCode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_stdrate`
--

DROP TABLE IF EXISTS `py_stdrate`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_stdrate` (
  `type` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `stdfix` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ord` float DEFAULT NULL,
  `sat` float DEFAULT NULL,
  `sun` float DEFAULT NULL,
  `pub` float DEFAULT NULL,
  `shift` float DEFAULT NULL,
  `relay` float DEFAULT NULL,
  `basicpay` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mth` smallint DEFAULT NULL,
  `pmth` smallint DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_tabcont`
--

DROP TABLE IF EXISTS `py_tabcont`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_tabcont` (
  `dept` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `loc` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `type1` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `desc1` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amt1` decimal(15,2) DEFAULT NULL,
  `ledger1` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amt2` decimal(15,2) DEFAULT NULL,
  `tax` decimal(15,2) DEFAULT NULL,
  `net` decimal(15,2) DEFAULT NULL,
  `roundup` decimal(5,2) DEFAULT NULL,
  `pmonth` tinyint NOT NULL,
  `coyname` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`dept`,`loc`,`pmonth`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_tax`
--

DROP TABLE IF EXISTS `py_tax`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_tax` (
  `INTER` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `val` int DEFAULT NULL,
  `perc` decimal(24,0) DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cumval` decimal(19,4) DEFAULT NULL,
  `lowbound` decimal(19,4) DEFAULT NULL,
  PRIMARY KEY (`INTER`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_tbllga`
--

DROP TABLE IF EXISTS `py_tbllga`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_tbllga` (
  `Lgcode` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Lgname` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Lghqs` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Statecode` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_tblstates`
--

DROP TABLE IF EXISTS `py_tblstates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_tblstates` (
  `Statecode` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Statename` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Statecapital` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `geoZone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Statecode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_tempbankoneoff`
--

DROP TABLE IF EXISTS `py_tempbankoneoff`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_tempbankoneoff` (
  `id` int NOT NULL AUTO_INCREMENT,
  `work_station` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `empno` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `one_type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `one_desc` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `title` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `surname` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `othername` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankname` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankbranch` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `acctno` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cbn_bank` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cbn_branch` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `net` decimal(15,2) DEFAULT NULL,
  `rec_count` int DEFAULT NULL,
  `payrollclass` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gsm_number` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=401082 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_tempnsitf`
--

DROP TABLE IF EXISTS `py_tempnsitf`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_tempnsitf` (
  `work_station` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `empl_no` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `salary` decimal(18,2) DEFAULT '0.00',
  `emple` decimal(18,2) DEFAULT '0.00',
  `emplr` decimal(18,2) DEFAULT '0.00',
  `tot` decimal(18,2) DEFAULT '0.00',
  `emol` decimal(18,2) DEFAULT '0.00',
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `procyear` int DEFAULT NULL,
  `procmonth` int DEFAULT NULL,
  `nsitf` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pfc` decimal(18,2) DEFAULT '0.00',
  `pfa` decimal(18,2) DEFAULT '0.00'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_tempslipnlpc`
--

DROP TABLE IF EXISTS `py_tempslipnlpc`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_tempslipnlpc` (
  `id` int NOT NULL AUTO_INCREMENT,
  `work_station` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `NUMB` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `surname` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `othername` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankacnumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankname` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradelevel` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradetype` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpc` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpa` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BP` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BPM` decimal(19,4) DEFAULT '0.0000',
  `loan` decimal(19,4) DEFAULT '0.0000',
  `ltenor` int DEFAULT '0',
  `lbal` decimal(19,4) DEFAULT '0.0000',
  `lmth` int DEFAULT '0',
  `ord` varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `desc1` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tpcoy` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tpaddr` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `prvtaxtodate` decimal(19,4) DEFAULT '0.0000',
  `taxtodate` decimal(19,4) DEFAULT '0.0000',
  `grstodate` decimal(19,4) DEFAULT '0.0000',
  `freetodate` decimal(19,4) DEFAULT '0.0000',
  `txbltodate` decimal(19,4) DEFAULT '0.0000',
  `currtax` decimal(19,4) DEFAULT '0.0000',
  `netpay` decimal(19,4) DEFAULT '0.0000',
  `groupcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `factory` varchar(70) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `location` varchar(70) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nsitf` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nsitfcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` int DEFAULT '0',
  `payclass` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_workstation` (`work_station`),
  KEY `idx_employee` (`NUMB`),
  KEY `idx_workstation_employee` (`work_station`,`NUMB`),
  KEY `idx_category` (`bpc`)
) ENGINE=InnoDB AUTO_INCREMENT=244013 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_tempsumm`
--

DROP TABLE IF EXISTS `py_tempsumm`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_tempsumm` (
  `work_station` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `fact` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `loc` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `type1` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `factory` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `locdesc` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `desc1` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amt1` decimal(15,2) DEFAULT NULL,
  `ledger1` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amt2` decimal(15,2) DEFAULT NULL,
  `tax` decimal(15,2) DEFAULT NULL,
  `net` decimal(15,2) DEFAULT NULL,
  `roundup` decimal(5,2) DEFAULT NULL,
  `pmonth` tinyint DEFAULT NULL,
  `coyname` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cyear` year DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_title`
--

DROP TABLE IF EXISTS `py_title`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_title` (
  `Titlecode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Description` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_created` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Titlecode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_totalemolument`
--

DROP TABLE IF EXISTS `py_totalemolument`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_totalemolument` (
  `title` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `tot_emolument` decimal(19,4) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_webpayregister`
--

DROP TABLE IF EXISTS `py_webpayregister`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_webpayregister` (
  `id` int NOT NULL AUTO_INCREMENT,
  `work_station` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `period` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payclass` varchar(2) COLLATE utf8mb4_unicode_ci NOT NULL,
  `serviceno` varchar(15) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fullname` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradelevel` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `deptname` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `factname` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `his_type` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpc` varchar(2) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpa` varchar(25) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `source` varchar(5) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amount` decimal(15,2) DEFAULT '0.00',
  `col_order` int DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `idx_reg_lookup` (`work_station`,`period`,`payclass`),
  KEY `idx_reg_emp` (`serviceno`),
  KEY `idx_reg_type` (`his_type`),
  KEY `idx_reg_colorder` (`col_order`)
) ENGINE=InnoDB AUTO_INCREMENT=221060 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_webpayregister_cols`
--

DROP TABLE IF EXISTS `py_webpayregister_cols`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_webpayregister_cols` (
  `id` int NOT NULL AUTO_INCREMENT,
  `work_station` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `period` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payclass` varchar(2) COLLATE utf8mb4_unicode_ci NOT NULL,
  `his_type` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpc` varchar(2) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpa` varchar(25) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `col_order` int DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `idx_cols_lookup` (`work_station`,`period`,`payclass`),
  KEY `idx_cols_order` (`col_order`)
) ENGINE=InnoDB AUTO_INCREMENT=1770 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_webpayslip`
--

DROP TABLE IF EXISTS `py_webpayslip`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_webpayslip` (
  `work_station` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NUMB` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpc` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpa` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BP` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BPM` decimal(19,4) DEFAULT NULL,
  `loan` decimal(19,4) DEFAULT NULL,
  `ltenor` int DEFAULT NULL,
  `lbal` decimal(19,4) DEFAULT NULL,
  `lmth` int DEFAULT NULL,
  `ord` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `desc1` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tpcoy` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tpaddr` varchar(70) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `title` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `surname` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `othername` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankacnumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankname` varchar(70) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradelevel` varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradetype` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `prvtaxtodate` decimal(19,4) DEFAULT NULL,
  `taxtodate` decimal(19,4) DEFAULT NULL,
  `grstodate` decimal(19,4) DEFAULT NULL,
  `freetodate` decimal(19,4) DEFAULT NULL,
  `txbltodate` decimal(19,4) DEFAULT NULL,
  `currtax` decimal(19,4) DEFAULT NULL,
  `netpay` decimal(19,4) DEFAULT NULL,
  `groupcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `factory` varchar(70) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `location` varchar(70) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nsitf` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nsitfcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` int DEFAULT NULL,
  `payclass` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ippis` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `source` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  KEY `idx_webpayslip_ws_ord_desc` (`work_station`,`ord`,`desc1`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_websalaryhistory`
--

DROP TABLE IF EXISTS `py_websalaryhistory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_websalaryhistory` (
  `id` int NOT NULL AUTO_INCREMENT,
  `work_station` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `numb` varchar(15) COLLATE utf8mb4_unicode_ci NOT NULL,
  `surname` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `othername` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `payclass` varchar(2) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `his_type` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bpc` varchar(2) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bpa` varchar(25) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `source` varchar(5) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `fromperiod` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `toperiod` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `period1` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt1` decimal(15,2) DEFAULT '0.00',
  `period2` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt2` decimal(15,2) DEFAULT '0.00',
  `period3` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt3` decimal(15,2) DEFAULT '0.00',
  `period4` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt4` decimal(15,2) DEFAULT '0.00',
  `period5` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt5` decimal(15,2) DEFAULT '0.00',
  `period6` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt6` decimal(15,2) DEFAULT '0.00',
  `period7` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt7` decimal(15,2) DEFAULT '0.00',
  `period8` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt8` decimal(15,2) DEFAULT '0.00',
  `period9` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt9` decimal(15,2) DEFAULT '0.00',
  `period10` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt10` decimal(15,2) DEFAULT '0.00',
  `period11` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt11` decimal(15,2) DEFAULT '0.00',
  `period12` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `amt12` decimal(15,2) DEFAULT '0.00',
  `generated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_wsh_station_numb` (`work_station`,`numb`),
  KEY `idx_wsh_station_range` (`work_station`,`fromperiod`,`toperiod`)
) ENGINE=InnoDB AUTO_INCREMENT=16549 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `py_wkemployees`
--

DROP TABLE IF EXISTS `py_wkemployees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `py_wkemployees` (
  `Empl_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Surname` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `OtherName` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Title` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TITLEDESC` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Sex` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `JobClass` varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Jobtitle` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaritalStatus` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Factory` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Location` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Birthdate` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DateEmpl` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DateLeft` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TELEPHONE` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `HOMEADDR` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_name` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Bankcode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bankbranch` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BankACNumber` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `InternalACNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `StateofOrigin` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `LocalGovt` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TaxCode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NSITFcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NHFcode` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `seniorno` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `command` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nok_addr` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language1` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency1` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language2` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency2` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Language3` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Fluency3` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Country` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Height` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Weight` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BloodGroup` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Genotype` varchar(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entry_mode` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Status` varchar(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datepmted` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateconfirmed` varchar(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `taxed` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradelevel` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gradetype` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entitlement` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `town` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT NULL,
  `nok_relation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `specialisation` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `accomm_type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `qual_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sp_qual_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rent_subsidy` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `instruction_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `command_allow` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `award` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payrollclass` char(2) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `taxstate` varchar(3) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gsm_number` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  KEY `idx_wkemployees_empid` (`Empl_ID`),
  KEY `idx_wkemployees_grade` (`Empl_ID`,`gradelevel`,`gradetype`),
  KEY `idx_wkemployees_dates` (`Empl_ID`,`datepmted`),
  KEY `idx_wkemployees_bankcode` (`Bankcode`),
  KEY `idx_wkemployees_location` (`Location`),
  KEY `idx_wkemployees_bank_account` (`BankACNumber`,`Bankcode`),
  KEY `idx_wkemployees_empno` (`Empl_ID`),
  KEY `idx_empl_id` (`Empl_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `role_menu_permissions`
--

DROP TABLE IF EXISTS `role_menu_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_menu_permissions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `role_id` int NOT NULL,
  `menu_item_id` int NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_role_menu` (`role_id`,`menu_item_id`),
  KEY `idx_role` (`role_id`),
  KEY `idx_menu` (`menu_item_id`),
  CONSTRAINT `role_menu_permissions_ibfk_1` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `role_menu_permissions_ibfk_2` FOREIGN KEY (`menu_item_id`) REFERENCES `menu_items` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2471 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `spouse`
--

DROP TABLE IF EXISTS `spouse`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `spouse` (
  `spouse_id` int NOT NULL AUTO_INCREMENT,
  `Empl_ID` varchar(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `spname` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `spstreet` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sptown` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Lgcode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Statecode` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `spphone` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `spemail` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sppobox` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `spactive` tinyint(1) DEFAULT '1',
  `createdby` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `datecreated` datetime DEFAULT CURRENT_TIMESTAMP,
  `Modifydate` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  `ModifyBy` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dateofbirth` date DEFAULT NULL,
  `marrieddate` date DEFAULT NULL,
  PRIMARY KEY (`spouse_id`),
  KEY `idx_spouse_empl` (`Empl_ID`),
  KEY `idx_spouse_active` (`spactive`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sync_exporters`
--

DROP TABLE IF EXISTS `sync_exporters`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_exporters` (
  `exporter_id` varchar(100) NOT NULL,
  `name` varchar(200) DEFAULT NULL,
  `key_id` varchar(64) NOT NULL,
  `public_key` text NOT NULL,
  `registered_by` varchar(100) DEFAULT NULL,
  `registered_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `deactivated_by` varchar(100) DEFAULT NULL,
  `deactivated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`exporter_id`,`key_id`),
  KEY `idx_sync_exporters_active` (`exporter_id`,`active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sync_packages`
--

DROP TABLE IF EXISTS `sync_packages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_packages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `fingerprint` varchar(20) NOT NULL,
  `payload_sha256` char(64) NOT NULL,
  `exporter_id` varchar(100) NOT NULL,
  `seq` int NOT NULL,
  `base_seq` int DEFAULT NULL,
  `kind` varchar(20) NOT NULL,
  `period` char(6) DEFAULT NULL,
  `databases_json` text,
  `header_json` mediumtext NOT NULL,
  `bytes` bigint NOT NULL,
  `chunk_size` int NOT NULL,
  `chunk_count` int NOT NULL,
  `file_path` varchar(500) DEFAULT NULL,
  `uploaded_by` varchar(100) DEFAULT NULL,
  `upload_started_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `upload_finished_at` datetime DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'uploading',
  `reject_reason` varchar(500) DEFAULT NULL,
  `applied_at` datetime DEFAULT NULL,
  `rolled_back_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_sync_packages_fp` (`fingerprint`),
  KEY `idx_sync_packages_seq` (`exporter_id`,`status`,`seq`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sync_publications`
--

DROP TABLE IF EXISTS `sync_publications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_publications` (
  `database_name` varchar(30) NOT NULL,
  `period` char(6) NOT NULL,
  `status` varchar(20) NOT NULL,
  `staff_count` int DEFAULT NULL,
  `total_net` decimal(20,4) DEFAULT NULL,
  `package_id` bigint unsigned DEFAULT NULL,
  `run_id` bigint unsigned DEFAULT NULL,
  `prepared_at` datetime DEFAULT NULL,
  `published_by` varchar(100) DEFAULT NULL,
  `published_at` datetime DEFAULT NULL,
  `withdrawn_by` varchar(100) DEFAULT NULL,
  `withdrawn_at` datetime DEFAULT NULL,
  `rolled_back_by` varchar(100) DEFAULT NULL,
  `rolled_back_at` datetime DEFAULT NULL,
  PRIMARY KEY (`database_name`,`period`),
  KEY `idx_sync_publications_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sync_runs`
--

DROP TABLE IF EXISTS `sync_runs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_runs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `run_uuid` char(36) NOT NULL,
  `package_id` bigint unsigned NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'received',
  `stage` varchar(200) DEFAULT NULL,
  `started_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `finished_at` datetime DEFAULT NULL,
  `live_at` datetime DEFAULT NULL,
  `error` text,
  `error_code` varchar(50) DEFAULT NULL,
  `summary` mediumtext,
  `started_by` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_sync_runs_uuid` (`run_uuid`),
  KEY `idx_sync_runs_package` (`package_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sync_table_state`
--

DROP TABLE IF EXISTS `sync_table_state`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_table_state` (
  `database_name` varchar(30) NOT NULL,
  `table_name` varchar(64) NOT NULL,
  `scope` varchar(100) NOT NULL DEFAULT '',
  `last_run_id` bigint unsigned DEFAULT NULL,
  `row_count` bigint DEFAULT NULL,
  `table_hash` varchar(80) DEFAULT NULL,
  `applied_at` datetime DEFAULT NULL,
  PRIMARY KEY (`database_name`,`table_name`,`scope`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sync_upload_chunks`
--

DROP TABLE IF EXISTS `sync_upload_chunks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_upload_chunks` (
  `fingerprint` varchar(20) NOT NULL,
  `chunk_no` int NOT NULL,
  `bytes` int NOT NULL,
  `received_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`fingerprint`,`chunk_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_mails`
--

DROP TABLE IF EXISTS `user_mails`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_mails` (
  `id` int NOT NULL AUTO_INCREMENT,
  `batch_id` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `from_user_id` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `from_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `from_email` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `to_user_id` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `to_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `to_email` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `subject` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `body` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_read` tinyint NOT NULL DEFAULT '0',
  `sent_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `delivered_at` timestamp NULL DEFAULT NULL,
  `read_at` timestamp NULL DEFAULT NULL,
  `deleted_by_sender` tinyint(1) DEFAULT '0',
  `deleted_by_receiver` tinyint(1) DEFAULT '0',
  `is_notification` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `idx_to_user` (`to_user_id`,`is_read`,`sent_at`),
  KEY `idx_from_user` (`from_user_id`,`sent_at`),
  KEY `idx_sent_at` (`sent_at`),
  KEY `idx_user_mails_read_at` (`read_at`),
  KEY `idx_user_mails_batch_id` (`batch_id`),
  KEY `idx_user_mails_from_sent` (`from_user_id`,`sent_at` DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `user_id` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_role` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('active','inactive','suspended') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'active',
  `phone_number` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `token` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `expiry_date` date DEFAULT NULL,
  `primary_class` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'hicaddata',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping events for database 'hicaddata'
--

--
-- Dumping routines for database 'hicaddata'
--
/*!50003 DROP PROCEDURE IF EXISTS `py_calculate_pay` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_calculate_pay`(
	IN p_user VARCHAR(50),
	IN p_batch_size INT,
	IN p_globalcoy VARCHAR(10),
	IN p_gtaxed VARCHAR(3)
)
BEGIN
    DECLARE v_month TINYINT DEFAULT 0;
    DECLARE v_year INT DEFAULT 0;
    DECLARE v_start DATETIME DEFAULT NOW();
    
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        INSERT INTO py_performance_log (procedure_name, status, started_at, completed_at, error_details)
        VALUES ('py_calculate_pay','FAILED', v_start, NOW(), 'Main calculation orchestrator failed');
        RESIGNAL;
    END;
    
    -- Get current month from BT05
    SELECT mth, ord INTO v_month, v_year 
    FROM py_stdrate 
    WHERE type='BT05' 
    LIMIT 1;
    
    -- Execute procedures in correct order matching legacy
    /* DO CALCULATION PROCESSES */
    CALL sp_calculate_01_complete_optimized(p_user, p_batch_size, p_globalcoy, p_gtaxed);
    /* DO SALARY RECONCILIATION */
	CALL sp_calculate_02_optimized(p_globalcoy);
    
    INSERT INTO py_performance_log (procedure_name, execution_time_ms, started_at, completed_at, status)
    VALUES ('py_calculate_pay', TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, v_start, NOW(), 'SUCCESS');
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_calculate_tax_optimized` */;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci ;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_calculate_tax_optimized`(
    IN p_user VARCHAR(100)
)
BEGIN
    proc_end: BEGIN
    
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_year INT;
    DECLARE v_month TINYINT;
    DECLARE v_total INT DEFAULT 0;
    DECLARE v_offset INT DEFAULT 0;
    DECLARE v_processed INT DEFAULT 0;
    DECLARE v_batch_size INT DEFAULT 1000;
    DECLARE v_batch_count INT DEFAULT 0;
    DECLARE v_min_tax_perc DECIMAL(5,2) DEFAULT 0;

    /* ====================================================
       Error Handler — rollback & log
       ==================================================== */
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        UPDATE py_process_control 
        SET status='FAILED', error_message='Tax calculation failed'
        WHERE process_year=COALESCE(v_year,0) AND process_month=COALESCE(v_month,0);

        INSERT INTO py_performance_log (procedure_name, process_year, process_month, status, started_at, completed_at, error_details)
        VALUES ('py_calculate_tax_optimized', COALESCE(v_year,0), COALESCE(v_month,0), 'FAILED', v_start, NOW(), CONCAT('Exception by ', COALESCE(p_user,'')));

        RESIGNAL;
    END;

    START TRANSACTION;

    /* ====================================================
       1️⃣ Get current BT05 payroll period
       ==================================================== */
    SELECT COALESCE(ord, YEAR(CURDATE())) INTO v_year FROM py_stdrate WHERE type='BT05' LIMIT 1;
    SELECT COALESCE(mth, MONTH(CURDATE())) INTO v_month FROM py_stdrate WHERE type='BT05' LIMIT 1;

    IF v_year IS NULL OR v_month IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BT05 not set in py_stdrate';
    END IF;

    /* ====================================================
       2️⃣ Get minimum tax percentage from inter=999
       ==================================================== */
    SELECT COALESCE(perc, 0) INTO v_min_tax_perc FROM py_tax WHERE inter=999 LIMIT 1;

    /* ====================================================
       3️⃣ Load total employees to process
       ==================================================== */
    SELECT COUNT(*) INTO v_total FROM py_mastercum WHERE his_type = v_month;
    IF v_total = 0 THEN
        INSERT INTO py_process_control (process_year, process_month, status, phase, started_by, started_date)
        VALUES (v_year, v_month, 'NO_RECORDS', 'TAX_CALC', p_user, NOW())
        ON DUPLICATE KEY UPDATE status='NO_RECORDS', phase='TAX_CALC', started_by=p_user, started_date=NOW();
        COMMIT;
        SELECT 'NO_RECORDS' AS status;
        LEAVE proc_end;
    END IF;

    /* ====================================================
       4️⃣ Create temporary table for tax slabs (from py_tax)
       ==================================================== */
    DROP TEMPORARY TABLE IF EXISTS tmp_taxslabs;
    CREATE TEMPORARY TABLE tmp_taxslabs (
        lowbound DECIMAL(15,2),
        highbound DECIMAL(15,2),
        val DECIMAL(15,2),
        perc DECIMAL(5,2),
        cumval DECIMAL(15,2)
    ) ENGINE=MEMORY;

    -- CRITICAL FIX: Load both lowbound and cumval for proper bracket calculation
    INSERT INTO tmp_taxslabs (lowbound, highbound, val, perc, cumval)
    SELECT 
        COALESCE(lowbound, 0),
        LEAD(lowbound) OVER (ORDER BY lowbound),
        COALESCE(val, 0),
        COALESCE(perc, 0),
        COALESCE(cumval, 0)
    FROM py_tax
    WHERE inter <> 999
    ORDER BY lowbound ASC;

    /* ====================================================
       5️⃣ Batch loop — progressive tax per employee
          MATCHES SQL Server py_calculate_tax logic exactly
       ==================================================== */
    WHILE v_offset < v_total DO
        DROP TEMPORARY TABLE IF EXISTS tmp_tax;
        CREATE TEMPORARY TABLE tmp_tax (
            his_empno VARCHAR(50) PRIMARY KEY,
            taxable DECIMAL(15,2),
            gross DECIMAL(15,2),
            tax_due DECIMAL(15,2),
            min_tax DECIMAL(15,2)
        ) ENGINE=MEMORY;

        -- Load batch with taxable amount and gross
        INSERT INTO tmp_tax (his_empno, taxable, gross, tax_due, min_tax)
        SELECT 
            his_empno, 
            COALESCE(his_taxabletodate, 0),
            COALESCE(his_grosstodate, 0),
            0,
            0
        FROM py_mastercum
        WHERE his_type = v_month
        ORDER BY his_empno
        LIMIT v_batch_size OFFSET v_offset;

        /* ====================================================
           CRITICAL FIX: Progressive tax calculation
           Matches SQL Server logic in py_calculate_tax procedure
           
           SQL Server algorithm:
           1. Loop through tax brackets in order
           2. For each bracket with cumval, add: (val * fmth * perc) / 1200
              WHILE taxable > (fmth * cumval / 12)
           3. Then find the bracket where taxable falls
           4. Add tax on amount above that bracket's lowbound
           5. Finally compare with minimum tax (pable * perc / 100)
           ==================================================== */
        
        -- Step 1: Calculate bracket-based tax using cumval
        -- This matches the first loop in SQL Server
        UPDATE tmp_tax t
        SET t.tax_due = (
            SELECT COALESCE(SUM(
                CASE
                    -- For each bracket, if taxable exceeds the bracket's cumulative threshold
                    WHEN t.taxable > (v_month * ts.cumval / 12) THEN
                        (ts.val * v_month * ts.perc) / 1200
                    ELSE 0
                END
            ), 0)
            FROM tmp_taxslabs ts
            WHERE ts.cumval > 0
        );

        -- Step 2: Find which bracket the taxable amount falls in
        -- Then add tax on the portion above that bracket's lowbound
        -- This matches the second loop in SQL Server
        UPDATE tmp_tax t
        SET t.tax_due = t.tax_due + (
            SELECT COALESCE(
                (t.taxable - (v_month * ts.lowbound / 12)) * ts.perc / 100,
                0
            )
            FROM tmp_taxslabs ts
            WHERE (v_month * ts.lowbound / 12) <= t.taxable
              AND (
                  ts.highbound IS NULL 
                  OR t.taxable < (v_month * ts.highbound / 12)
              )
            ORDER BY ts.lowbound DESC
            LIMIT 1
        )
        WHERE t.taxable > 0;

        -- Step 3: Calculate minimum tax (matches SQL Server minimum check)
        UPDATE tmp_tax t
        SET t.min_tax = t.gross * v_min_tax_perc / 100;

        -- Step 4: Take the greater of calculated tax or minimum tax
        UPDATE tmp_tax t
        SET t.tax_due = GREATEST(t.tax_due, t.min_tax);

        -- Round to 2 decimal places (matches SQL Server)
        UPDATE tmp_tax
        SET tax_due = ROUND(tax_due, 2);

        /* ====================================================
           6️⃣ Update master cumulative records
           CRITICAL: Only update taxtodate, NOT nettodate
           Net calculation should be done in main calculation
           ==================================================== */
        UPDATE py_mastercum mc
        JOIN tmp_tax t ON mc.his_empno = t.his_empno
        SET mc.his_taxtodate = t.tax_due
        WHERE mc.his_type = v_month;

        SET v_batch_count = (SELECT COUNT(*) FROM tmp_tax);
        SET v_processed = v_processed + v_batch_count;

        DROP TEMPORARY TABLE IF EXISTS tmp_tax;
        SET v_offset = v_offset + v_batch_size;
    END WHILE;

    /* ====================================================
       7️⃣ Finalize logging
       ==================================================== */
    INSERT INTO py_process_control (process_year, process_month, status, phase, started_by, started_date)
    VALUES (v_year, v_month, 'TAX_DONE', 'TAX_CALC', p_user, NOW())
    ON DUPLICATE KEY UPDATE status='TAX_DONE', phase='TAX_CALC', started_by=p_user, started_date=NOW();

    INSERT INTO py_performance_log (procedure_name, process_year, process_month, records_processed, execution_time_ms, started_at, completed_at, status)
    VALUES ('py_calculate_tax_optimized', v_year, v_month, v_processed,
            TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, v_start, NOW(), 'SUCCESS');

    COMMIT;

    SELECT 
        'SUCCESS' AS status,
        v_processed AS employees_processed,
        TIMESTAMPDIFF(SECOND, v_start, NOW()) AS time_seconds;
    END proc_end;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ;
/*!50003 DROP PROCEDURE IF EXISTS `py_collate_payslip` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_collate_payslip`(
	IN p_empnumber VARCHAR(15),
	IN p_wmoth VARCHAR(12),
	IN p_yrdesc VARCHAR(4),
	IN p_payrollclass VARCHAR(2),
	IN p_printind CHAR(1),
	IN p_station VARCHAR(20),
	IN p_Lastno VARCHAR(15)
)
BEGIN
	DECLARE v_kount, v_mth, v_nmth, v_procmth INT;
	DECLARE v_Sname VARCHAR(20);
	DECLARE v_oname VARCHAR(50);
	DECLARE v_wdept, v_fact VARCHAR(10);
	DECLARE v_histype VARCHAR(5);
	DECLARE v_typedesc VARCHAR(30);
	DECLARE v_Title VARCHAR(15);
	DECLARE v_bankacno, v_bankacnod VARCHAR(15);
	DECLARE v_totamtpayable, v_hisamt, v_netsal DECIMAL(19,4);
	DECLARE v_wdate, v_cdate DATETIME;
	DECLARE v_ippis VARCHAR(3);
	DECLARE v_bpa VARCHAR(15);
	DECLARE v_bpc VARCHAR(2);
	DECLARE v_Email VARCHAR(150);
	DECLARE v_gradelevel VARCHAR(6);
	DECLARE v_wbname, v_fname, v_dname, v_pfaname VARCHAR(70);
	DECLARE v_bankcode, v_bankbranch VARCHAR(6);
	DECLARE v_grdtype VARCHAR(10);
	DECLARE v_wpdate, v_wdatep VARCHAR(10);
	DECLARE v_nsitfcode, v_pfacode VARCHAR(20);
	DECLARE v_currdate VARCHAR(10);
	DECLARE v_payind VARCHAR(1);
	
	DECLARE v_done INT DEFAULT FALSE;
	DECLARE v_rst_done INT DEFAULT FALSE;
	DECLARE v_rst1_done INT DEFAULT FALSE;
	DECLARE v_rst2_done INT DEFAULT FALSE;
	DECLARE v_rstd_done INT DEFAULT FALSE;
	
	-- Cursor declarations
	DECLARE rst CURSOR FOR
		SELECT EMPL_ID, Surname, othername, location, factory, Title, bankcode, bankbranch, 
			   BankACNumber, gradelevel, gradetype, pfacode, nsitfcode, datepmted
		FROM hicaddata.hr_employees 
		WHERE (p_printind = '1' AND EMPL_ID >= p_empnumber AND EMPL_ID <= p_Lastno AND payrollclass = p_payrollclass AND LENGTH(IFNULL(dateleft, '')) = 0)
		   OR (p_printind != '1' AND payrollclass = p_payrollclass AND LENGTH(IFNULL(dateleft, '')) = 0);
	
	DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = TRUE;
	
	-- Get month values
	SELECT mth INTO v_mth FROM hicaddata.py_stdrate WHERE type = 'BT05' LIMIT 1;
	SELECT cmonth INTO v_procmth FROM hicaddata.ac_months WHERE mthdesc = p_wmoth LIMIT 1;
	SET v_currdate = CONCAT('01/', LPAD(v_procmth, 2, '0'), '/', p_yrdesc);
	
	-- Open main employee cursor
	OPEN rst;
	
	rst_loop: LOOP
		FETCH rst INTO p_empnumber, v_Sname, v_oname, v_wdept, v_fact, v_Title, v_bankcode, 
					   v_bankbranch, v_bankacno, v_gradelevel, v_grdtype, v_pfacode, v_nsitfcode, v_wpdate;
		
		IF v_done THEN
			CLOSE rst;
			LEAVE rst_loop;
		END IF;
		
		-- Process employee date and grade level
		SET v_wdatep = CONCAT(SUBSTRING(v_wpdate, 5, 2), '/', SUBSTRING(v_wpdate, 7, 2), '/', SUBSTRING(v_wpdate, 1, 4));
		SET v_cdate = STR_TO_DATE(v_currdate, '%d/%m/%Y');
		SET v_wdate = STR_TO_DATE(v_wdatep, '%m/%d/%Y');
		SET v_kount = TIMESTAMPDIFF(MONTH, v_wdate, v_cdate);
		SET v_kount = v_kount / 12;
		SET v_kount = v_kount + CAST(SUBSTRING(v_gradelevel, 3, 2) AS UNSIGNED);
		SET v_gradelevel = CONCAT(SUBSTRING(v_gradelevel, 1, 2), LPAD(v_kount, 2, '0'));
		SET v_Title = IFNULL(v_Title, 'Mr.');
		
		-- Get bank name
		SELECT bankname INTO v_wbname 
		FROM hicaddata.py_bank 
		WHERE bankcode = v_bankcode 
		ORDER BY branchcode DESC 
		LIMIT 1;
		
		-- Get factory and department info
		SET v_fact = IFNULL(v_fact, '0');
		SELECT busdesc INTO v_fname 
		FROM hicaddata.ac_businessline 
		WHERE busline = TRIM(v_fact) 
		LIMIT 1;
		
		SET v_wdept = IFNULL(v_wdept, '0');
		SELECT unitdesc INTO v_dname 
		FROM hicaddata.ac_costcentre 
		WHERE unitcode = TRIM(v_wdept) 
		LIMIT 1;
		
		SELECT pfadesc INTO v_pfaname 
		FROM hicaddata.py_pfa 
		WHERE pfacode = v_pfacode 
		LIMIT 1;
		
		IF v_procmth = v_mth THEN
			-- Process current month
			BEGIN
				DECLARE rst1 CURSOR FOR
					SELECT his_netmth 
					FROM hicaddata.py_mastercum 
					WHERE his_empno = p_empnumber AND his_type = v_mth;
				
				DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_rst1_done = TRUE;
				
				OPEN rst1;
				FETCH rst1 INTO v_netsal;
				
				IF v_rst1_done THEN
					CLOSE rst1;
					ITERATE rst_loop;
				END IF;
				
				CLOSE rst1;
			END;
			
			-- Process transactions
			BEGIN
				DECLARE rst2 CURSOR FOR
					SELECT amtthismth, his_type, nmth, totamtpayable 
					FROM hicaddata.py_masterpayded 
					WHERE his_empno = p_empnumber 
					  AND amtthismth > 0 
					  AND LEFT(his_type, 2) != 'FP' 
					ORDER BY his_type;
				
				DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_rst2_done = TRUE;
				
				OPEN rst2;
				SET v_rst2_done = FALSE;
				
				rst2_loop: LOOP
					FETCH rst2 INTO v_hisamt, v_histype, v_nmth, v_totamtpayable;
					
					IF v_rst2_done THEN
						CLOSE rst2;
						LEAVE rst2_loop;
					END IF;
					
					IF IFNULL(v_nmth, 0) = 0 THEN 
						SET v_totamtpayable = 0; 
					END IF;
					
					SELECT elmdesc INTO v_typedesc 
					FROM hicaddata.py_elementtype 
					WHERE paymenttype = v_histype 
					LIMIT 1;
					
					SELECT ipis INTO v_ippis 
					FROM hicaddata.py_elementtype 
					WHERE paymenttype = v_histype 
					LIMIT 1;
					
					SET v_ippis = IFNULL(v_ippis, 'No');
					IF v_ippis != 'Yes' THEN 
						SET v_ippis = 'No'; 
					END IF;
					
					IF v_ippis = 'Yes' THEN
						ITERATE rst2_loop;
					END IF;
					
					-- Store transactions in their groups
					IF SUBSTRING(v_histype, 1, 2) = 'BP' OR SUBSTRING(v_histype, 1, 2) = 'BT' THEN
						SET v_bpa = 'TAXABLE PAYMENT';
						SET v_bpc = 'BP';
						SET v_nmth = 0;
						SET v_totamtpayable = 0;
					ELSEIF SUBSTRING(v_histype, 1, 2) = 'PR' OR SUBSTRING(v_histype, 1, 2) = 'PL' THEN
						SET v_bpa = 'DEDUCTIONS';
						SET v_bpc = 'PR';
					ELSEIF SUBSTRING(v_histype, 1, 2) = 'PT' THEN
						SET v_bpa = 'NON-TAXABLE PAYMENT';
						SET v_bpc = 'PT';
						SET v_nmth = 0;
						SET v_totamtpayable = 0;
					END IF;
					
					SELECT COUNT(*) INTO v_kount 
					FROM hicaddata.py_webpayslip 
					WHERE work_station = p_station 
					  AND numb = p_empnumber 
					  AND bp = LEFT(v_typedesc, 30);
					
					IF v_kount = 0 THEN
						INSERT INTO hicaddata.py_webpayslip
						(work_station, numb, bpm, bp, bpc, bpa, desc1, ord, tpcoy, gradetype, nsitfcode,
						 Title, factory, tpaddr, Location, surname, othername, nsitf,
						 Email, payclass, bankname, bankacnumber, gradelevel, lmth, lbal, ippis)
						VALUES
						(p_station, p_empnumber, v_hisamt, LEFT(v_typedesc, 30), SUBSTRING(v_histype, 1, 2), 
						 v_bpa, p_wmoth, p_yrdesc, CONCAT(p_wmoth, ',', p_yrdesc), v_ippis, v_nsitfcode,
						 v_Title, v_fname, '', v_dname, v_Sname, v_oname, v_pfaname,
						 v_Email, p_payrollclass, v_wbname, v_bankacno, v_gradelevel, v_nmth, v_totamtpayable, v_ippis);
					END IF;
					
				END LOOP;
			END;
			
		ELSE
			-- Process historical data
			BEGIN
				DECLARE rstd CURSOR FOR
					SELECT his_type, 
						   CASE v_procmth
							   WHEN 1 THEN amtthismth1
							   WHEN 2 THEN amtthismth2
							   WHEN 3 THEN amtthismth3
							   WHEN 4 THEN amtthismth4
							   WHEN 5 THEN amtthismth5
							   WHEN 6 THEN amtthismth6
							   WHEN 7 THEN amtthismth7
							   WHEN 8 THEN amtthismth8
							   WHEN 9 THEN amtthismth9
							   WHEN 10 THEN amtthismth10
							   WHEN 11 THEN amtthismth11
							   WHEN 12 THEN amtthismth12
						   END,
						   CASE v_procmth
							   WHEN 1 THEN nmth1
							   WHEN 2 THEN nmth2
							   WHEN 3 THEN nmth3
							   WHEN 4 THEN nmth4
							   WHEN 5 THEN nmth5
							   WHEN 6 THEN nmth6
							   WHEN 7 THEN nmth7
							   WHEN 8 THEN nmth8
							   WHEN 9 THEN nmth9
							   WHEN 10 THEN nmth10
							   WHEN 11 THEN nmth11
							   WHEN 12 THEN nmth12
						   END,
						   CASE v_procmth
							   WHEN 1 THEN totamtpayable1
							   WHEN 2 THEN totamtpayable2
							   WHEN 3 THEN totamtpayable3
							   WHEN 4 THEN totamtpayable4
							   WHEN 5 THEN totamtpayable5
							   WHEN 6 THEN totamtpayable6
							   WHEN 7 THEN totamtpayable7
							   WHEN 8 THEN totamtpayable8
							   WHEN 9 THEN totamtpayable9
							   WHEN 10 THEN totamtpayable10
							   WHEN 11 THEN totamtpayable11
							   WHEN 12 THEN totamtpayable12
						   END,
						   CASE v_procmth
							   WHEN 1 THEN payindic1
							   WHEN 2 THEN payindic2
							   WHEN 3 THEN payindic3
							   WHEN 4 THEN payindic4
							   WHEN 5 THEN payindic5
							   WHEN 6 THEN payindic6
							   WHEN 7 THEN payindic7
							   WHEN 8 THEN payindic8
							   WHEN 9 THEN payindic9
							   WHEN 10 THEN payindic10
							   WHEN 11 THEN payindic11
							   WHEN 12 THEN payindic12
						   END
					FROM hicaddata.py_payhistory 
					WHERE his_empno = p_empnumber 
					  AND his_year = p_yrdesc 
					  AND his_type != 'PY01';
				
				DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_rstd_done = TRUE;
				
				-- Get bank code and account number for the month
				SET @sql = CONCAT('SELECT bankcode', v_procmth, ', bankacnumber', v_procmth, 
								  ' INTO @v_bankcode, @v_bankacnod FROM hicaddata.py_payhistory ',
								  'WHERE his_empno = ''', p_empnumber, ''' AND his_year = ''', p_yrdesc, 
								  ''' AND his_type = ''PY01'' LIMIT 1');
				
				PREPARE stmt FROM @sql;
				EXECUTE stmt;
				DEALLOCATE PREPARE stmt;
				
				SET v_bankcode = @v_bankcode;
				SET v_bankacnod = @v_bankacnod;
				
				OPEN rstd;
				SET v_rstd_done = FALSE;
				
				rstd_loop: LOOP
					FETCH rstd INTO v_histype, v_hisamt, v_nmth, v_totamtpayable, v_payind;
					
					IF v_rstd_done THEN
						CLOSE rstd;
						LEAVE rstd_loop;
					END IF;
					
					IF IFNULL(v_hisamt, 0) = 0 THEN
						ITERATE rstd_loop;
					END IF;
					
					IF IFNULL(v_bankcode, '0') != '0' THEN
						SELECT bankname INTO v_wbname 
						FROM hicaddata.py_bank 
						WHERE bankcode = v_bankcode 
						ORDER BY branchcode DESC 
						LIMIT 1;
					END IF;
					
					IF IFNULL(v_bankacnod, '') != '' THEN 
						SET v_bankacno = v_bankacnod; 
					END IF;
					
					IF IFNULL(v_nmth, 0) = 0 THEN 
						SET v_totamtpayable = 0; 
					END IF;
					
					SELECT elmdesc INTO v_typedesc 
					FROM hicaddata.py_elementtype 
					WHERE paymenttype = v_histype 
					LIMIT 1;
					
					SELECT ipis INTO v_ippis 
					FROM hicaddata.py_elementtype 
					WHERE paymenttype = v_histype 
					LIMIT 1;
					
					SET v_ippis = IFNULL(v_ippis, 'No');
					IF v_ippis != 'Yes' THEN 
						SET v_ippis = 'No'; 
					END IF;
					
					IF v_ippis = 'Yes' THEN
						ITERATE rstd_loop;
					END IF;
					
					-- Store transactions in their groups
					IF SUBSTRING(v_histype, 1, 2) = 'BP' OR SUBSTRING(v_histype, 1, 2) = 'BT' THEN
						SET v_bpa = 'TAXABLE PAYMENT';
						SET v_bpc = 'BP';
						SET v_nmth = 0;
						SET v_totamtpayable = 0;
					ELSEIF SUBSTRING(v_histype, 1, 2) = 'PR' OR SUBSTRING(v_histype, 1, 2) = 'PL' THEN
						SET v_bpa = 'DEDUCTIONS';
						SET v_bpc = 'PR';
					ELSEIF SUBSTRING(v_histype, 1, 2) = 'PT' THEN
						SET v_bpa = 'NON-TAXABLE PAYMENT';
						SET v_bpc = 'PT';
						SET v_nmth = 0;
						SET v_totamtpayable = 0;
					END IF;
					
					SELECT COUNT(*) INTO v_kount 
					FROM hicaddata.py_webpayslip 
					WHERE work_station = p_station 
					  AND numb = p_empnumber 
					  AND bp = LEFT(v_typedesc, 30);
					
					IF v_kount = 0 THEN
						INSERT INTO hicaddata.py_webpayslip
						(work_station, numb, bpm, bp, bpc, bpa, desc1, ord, tpcoy, gradetype, nsitfcode,
						 Title, factory, tpaddr, Location, surname, othername, nsitf,
						 Email, payclass, bankname, bankacnumber, gradelevel, lmth, lbal, ippis)
						VALUES
						(p_station, p_empnumber, v_hisamt, LEFT(v_typedesc, 30), SUBSTRING(v_histype, 1, 2), 
						 v_bpa, p_wmoth, p_yrdesc, CONCAT(p_wmoth, ',', p_yrdesc), v_ippis, v_nsitfcode,
						 v_Title, v_fname, '', v_dname, v_Sname, v_oname, v_pfaname,
						 v_Email, p_payrollclass, v_wbname, v_bankacno, v_gradelevel, v_nmth, v_totamtpayable, v_ippis);
					END IF;
					
				END LOOP;
			END;
		END IF;
		
	END LOOP;
	
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_compute_arrears` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_compute_arrears`(
    IN p_empno          VARCHAR(10),
    IN p_row_type        VARCHAR(10),   -- 'REGULAR' or 'OTHERS'
    IN p_item_type       VARCHAR(6),    -- payroll item / saltype code
    IN p_subdate1        DATE,
    IN p_subdate2         DATE,
    IN p_salcode          VARCHAR(10),   -- salary scale code (REGULAR only)
    IN p_old_grdlevel     VARCHAR(4),    -- packed GGSS (REGULAR only)
    IN p_new_grdlevel     VARCHAR(4),    -- packed GGSS (REGULAR only)
    IN p_old_amount       DECIMAL(15,2), -- OTHERS only
    IN p_new_amount       DECIMAL(15,2), -- OTHERS only
    IN p_wstation         VARCHAR(20),
    IN p_chkstoppage      TINYINT
)
BEGIN
    DECLARE v_surname       VARCHAR(20);
    DECLARE v_othername     VARCHAR(20);
    DECLARE v_title         VARCHAR(10);
    DECLARE v_datepmted     VARCHAR(10);

    DECLARE v_old_grade     CHAR(2);
    DECLARE v_old_step      INT;
    DECLARE v_new_grade     CHAR(2);
    DECLARE v_new_step      INT;

    DECLARE v_old_annual    DECIMAL(15,2);
    DECLARE v_new_annual    DECIMAL(15,2);
    DECLARE v_old_amt       DECIMAL(15,2);
    DECLARE v_new_amt       DECIMAL(15,2);

    DECLARE v_wdesc         VARCHAR(30);

    DECLARE v_mm            INT;          -- months between dates
    DECLARE v_days          INT;          -- fallback day count when mm = 0
    DECLARE v_work          VARCHAR(20);
    DECLARE v_diffamt       DECIMAL(15,2);
    DECLARE v_netamt        DECIMAL(15,2);

    DECLARE v_employee_found INT DEFAULT 0;
    DECLARE v_skip            INT DEFAULT 0;

    -- ---- 1. Employee lookup (was the rs cursor) ----
    SELECT surname, othername, Title, datepmted, COUNT(*) OVER ()
      INTO v_surname, v_othername, v_title, v_datepmted, v_employee_found
      FROM hr_employees
     WHERE empl_id = p_empno
     LIMIT 1;

    IF v_employee_found IS NULL OR v_employee_found = 0 THEN
        -- Mirrors legacy "return 99": employee not found
        SELECT 99 AS result_code, 'Employee not found' AS message;
    ELSE

        -- ---- 2. Resolve OLD / NEW amounts ----
        IF p_row_type = 'REGULAR' THEN

            SET v_old_grade = LEFT(p_old_grdlevel, 2);
            SET v_old_step  = CAST(RIGHT(p_old_grdlevel, 2) AS UNSIGNED);
            SET v_new_grade = LEFT(p_new_grdlevel, 2);
            SET v_new_step  = CAST(RIGHT(p_new_grdlevel, 2) AS UNSIGNED);

            IF v_old_step > 20 THEN SET v_old_step = 20; END IF;
            IF v_new_step > 20 THEN SET v_new_step = 20; END IF;
            IF v_old_step < 1  THEN SET v_old_step = 1;  END IF;
            IF v_new_step < 1  THEN SET v_new_step = 1;  END IF;

            -- OLD amount: pick stepN column for the OLD grade/step
            SELECT
                CASE v_old_step
                    WHEN 1 THEN step1  WHEN 2 THEN step2  WHEN 3 THEN step3
                    WHEN 4 THEN step4  WHEN 5 THEN step5  WHEN 6 THEN step6
                    WHEN 7 THEN step7  WHEN 8 THEN step8  WHEN 9 THEN step9
                    WHEN 10 THEN step10 WHEN 11 THEN step11 WHEN 12 THEN step12
                    WHEN 13 THEN step13 WHEN 14 THEN step14 WHEN 15 THEN step15
                    WHEN 16 THEN step16 WHEN 17 THEN step17 WHEN 18 THEN step18
                    WHEN 19 THEN step19 ELSE step20
                END
              INTO v_old_annual
              FROM py_salaryscale
             WHERE salcode = p_salcode
               AND saltype = p_item_type
               AND grade   = v_old_grade
             LIMIT 1;

            -- NEW amount: pick stepN column for the NEW grade/step
            SELECT
                CASE v_new_step
                    WHEN 1 THEN step1  WHEN 2 THEN step2  WHEN 3 THEN step3
                    WHEN 4 THEN step4  WHEN 5 THEN step5  WHEN 6 THEN step6
                    WHEN 7 THEN step7  WHEN 8 THEN step8  WHEN 9 THEN step9
                    WHEN 10 THEN step10 WHEN 11 THEN step11 WHEN 12 THEN step12
                    WHEN 13 THEN step13 WHEN 14 THEN step14 WHEN 15 THEN step15
                    WHEN 16 THEN step16 WHEN 17 THEN step17 WHEN 18 THEN step18
                    WHEN 19 THEN step19 ELSE step20
                END
              INTO v_new_annual
              FROM py_salaryscale
             WHERE salcode = p_salcode
               AND saltype = p_item_type
               AND grade   = v_new_grade
             LIMIT 1;

            SET v_old_amt = ROUND(IFNULL(v_old_annual, 0) / 12, 2);
            SET v_new_amt = ROUND(IFNULL(v_new_annual, 0) / 12, 2);

        ELSE
            -- OTHERS: amounts are user-supplied directly, no scale lookup
            SET v_old_amt = IFNULL(p_old_amount, 0);
            SET v_new_amt = IFNULL(p_new_amount, 0);
        END IF;

        -- ---- 3. Description lookup (was rd cursor on py_elementtype) ----
        SELECT elmdesc INTO v_wdesc
          FROM py_elementtype
         WHERE paymenttype = p_item_type
         LIMIT 1;
        SET v_wdesc = IFNULL(v_wdesc, '*NO DESC');

        -- ---- 4. Stoppage override ----
        IF p_chkstoppage = 1 THEN
            SET v_old_amt = 0;
        END IF;

        -- ---- 5. Month / day diff (was @mm / @work / @mmh) ----
        SET v_mm = TIMESTAMPDIFF(MONTH, p_subdate1, p_subdate2);

        IF v_mm > 0 THEN
            SET v_work   = CONCAT(v_mm, ' Months');
            SET v_diffamt = (v_new_amt - v_old_amt) * v_mm;
        ELSE
            SET v_days = DATEDIFF(p_subdate2, p_subdate1) + 1;
            SET v_work = CONCAT(v_days, ' Days');
            SET v_diffamt = (v_new_amt - v_old_amt) * v_days / DAY(LAST_DAY(p_subdate2));
        END IF;

        SET v_netamt = ROUND(v_diffamt, 2);

        -- ---- 6. Skip negative periods (legacy "If @mm < 0 GoTo endcheck") ----
        IF v_mm < 0 THEN
            SET v_skip = 1;
        END IF;

        IF v_skip = 0 THEN
            INSERT INTO py_tempslipnlpc
                (work_station, surname, othername, Title, gradelevel, bpc, bankname,
                 numb, bpa, desc1, tpcoy, bpm, loan, bp, nsitfcode, lbal, netpay,
                 gradetype, nsitf)
            VALUES
                (p_wstation, v_surname, v_othername, v_title,
                 IF(p_row_type = 'REGULAR', p_new_grdlevel, NULL),
                 LEFT(p_item_type, 2), v_datepmted, p_empno, p_item_type,
                 p_subdate1, p_subdate2, v_new_amt, v_old_amt, v_wdesc, v_work,
                 (v_new_amt - v_old_amt), v_netamt, p_salcode, p_subdate1);
        END IF;

        -- ---- 7. Cleanup guard (legacy: delete rows where bp LIKE '%ARREAR%') ----
        DELETE FROM py_tempslipnlpc WHERE bp LIKE '%ARREAR%';

        -- ---- 8. Return the computed line to the caller ----
        SELECT
            0                AS result_code,
            p_empno          AS empno,
            p_item_type      AS item_type,
            p_row_type       AS row_type,
            v_wdesc          AS description,
            v_old_amt        AS old_amount,
            v_new_amt        AS new_amount,
            v_work           AS duration_label,
            v_netamt         AS net_arrears,
            v_skip           AS skipped;

    END IF;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_create_sub_file1` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_create_sub_file1`(
	IN p_tempno VARCHAR(10)
)
BEGIN
	-- Drop temporary table if exists
	DROP TEMPORARY TABLE IF EXISTS py_TEMP_payhistory;
	
	-- Create temporary table structure
	CREATE TEMPORARY TABLE py_TEMP_payhistory(
		his_empno VARCHAR(10) NOT NULL,
		his_year VARCHAR(4) NOT NULL,
		his_type VARCHAR(6) NOT NULL,
		amtthismth1 DECIMAL(19,4) NULL,
		totamtpayable1 DECIMAL(19,4) NULL,
		totpaidtodate1 DECIMAL(19,4) NULL,
		Initialloan1 DECIMAL(19,4) NULL,
		payindic1 VARCHAR(1) NULL,
		nmth1 SMALLINT NULL,
		loan1 DECIMAL(19,4) NULL,
		amtthismth2 DECIMAL(19,4) NULL,
		totamtpayable2 DECIMAL(19,4) NULL,
		totpaidtodate2 DECIMAL(19,4) NULL,
		Initialloan2 DECIMAL(19,4) NULL,
		payindic2 VARCHAR(1) NULL,
		nmth2 SMALLINT NULL,
		loan2 DECIMAL(19,4) NULL,
		amtthismth3 DECIMAL(19,4) NULL,
		totamtpayable3 DECIMAL(19,4) NULL,
		totpaidtodate3 DECIMAL(19,4) NULL,
		Initialloan3 DECIMAL(19,4) NULL,
		payindic3 VARCHAR(1) NULL,
		nmth3 SMALLINT NULL,
		loan3 DECIMAL(19,4) NULL,
		amtthismth4 DECIMAL(19,4) NULL,
		totamtpayable4 DECIMAL(19,4) NULL,
		totpaidtodate4 DECIMAL(19,4) NULL,
		Initialloan4 DECIMAL(19,4) NULL,
		payindic4 VARCHAR(1) NULL,
		nmth4 SMALLINT NULL,
		loan4 DECIMAL(19,4) NULL,
		amtthismth5 DECIMAL(19,4) NULL,
		totamtpayable5 DECIMAL(19,4) NULL,
		totpaidtodate5 DECIMAL(19,4) NULL,
		Initialloan5 DECIMAL(19,4) NULL,
		payindic5 VARCHAR(1) NULL,
		nmth5 SMALLINT NULL,
		loan5 DECIMAL(19,4) NULL,
		amtthismth6 DECIMAL(19,4) NULL,
		totamtpayable6 DECIMAL(19,4) NULL,
		totpaidtodate6 DECIMAL(19,4) NULL,
		Initialloan6 DECIMAL(19,4) NULL,
		payindic6 VARCHAR(1) NULL,
		nmth6 SMALLINT NULL,
		loan6 DECIMAL(19,4) NULL,
		amtthismth7 DECIMAL(19,4) NULL,
		totamtpayable7 DECIMAL(19,4) NULL,
		totpaidtodate7 DECIMAL(19,4) NULL,
		Initialloan7 DECIMAL(19,4) NULL,
		payindic7 VARCHAR(1) NULL,
		nmth7 SMALLINT NULL,
		loan7 DECIMAL(19,4) NULL,
		amtthismth8 DECIMAL(19,4) NULL,
		totamtpayable8 DECIMAL(19,4) NULL,
		totpaidtodate8 DECIMAL(19,4) NULL,
		Initialloan8 DECIMAL(19,4) NULL,
		payindic8 VARCHAR(1) NULL,
		nmth8 SMALLINT NULL,
		loan8 DECIMAL(19,4) NULL,
		amtthismth9 DECIMAL(19,4) NULL,
		totamtpayable9 DECIMAL(19,4) NULL,
		totpaidtodate9 DECIMAL(19,4) NULL,
		Initialloan9 DECIMAL(19,4) NULL,
		payindic9 VARCHAR(1) NULL,
		nmth9 SMALLINT NULL,
		loan9 DECIMAL(19,4) NULL,
		amtthismth10 DECIMAL(19,4) NULL,
		totamtpayable10 DECIMAL(19,4) NULL,
		totpaidtodate10 DECIMAL(19,4) NULL,
		Initialloan10 DECIMAL(19,4) NULL,
		payindic10 VARCHAR(1) NULL,
		nmth10 SMALLINT NULL,
		loan10 DECIMAL(19,4) NULL,
		amtthismth11 DECIMAL(19,4) NULL,
		totamtpayable11 DECIMAL(19,4) NULL,
		totpaidtodate11 DECIMAL(19,4) NULL,
		Initialloan11 DECIMAL(19,4) NULL,
		payindic11 VARCHAR(1) NULL,
		nmth11 SMALLINT NULL,
		loan11 DECIMAL(19,4) NULL,
		amtthismth12 DECIMAL(19,4) NULL,
		totamtpayable12 DECIMAL(19,4) NULL,
		totpaidtodate12 DECIMAL(19,4) NULL,
		Initialloan12 DECIMAL(19,4) NULL,
		payindic12 VARCHAR(1) NULL,
		nmth12 SMALLINT NULL,
		loan12 DECIMAL(19,4) NULL,
		bankcode1 VARCHAR(10) NULL,
		bankbranch1 VARCHAR(5) NULL,
		bankacnumber1 VARCHAR(20) NULL,
		bankcode2 VARCHAR(10) NULL,
		bankbranch2 VARCHAR(5) NULL,
		bankacnumber2 VARCHAR(20) NULL,
		bankcode3 VARCHAR(10) NULL,
		bankbranch3 VARCHAR(5) NULL,
		bankacnumber3 VARCHAR(20) NULL,
		bankcode4 VARCHAR(10) NULL,
		bankbranch4 VARCHAR(5) NULL,
		bankacnumber4 VARCHAR(20) NULL,
		bankcode5 VARCHAR(10) NULL,
		bankbranch5 VARCHAR(5) NULL,
		bankacnumber5 VARCHAR(20) NULL,
		bankcode6 VARCHAR(10) NULL,
		bankbranch6 VARCHAR(5) NULL,
		bankacnumber6 VARCHAR(20) NULL,
		bankcode7 VARCHAR(10) NULL,
		bankbranch7 VARCHAR(5) NULL,
		bankacnumber7 VARCHAR(20) NULL,
		bankcode8 VARCHAR(10) NULL,
		bankbranch8 VARCHAR(5) NULL,
		bankacnumber8 VARCHAR(20) NULL,
		bankcode9 VARCHAR(10) NULL,
		bankbranch9 VARCHAR(5) NULL,
		bankacnumber9 VARCHAR(20) NULL,
		bankcode10 VARCHAR(10) NULL,
		bankbranch10 VARCHAR(5) NULL,
		bankacnumber10 VARCHAR(20) NULL,
		bankcode11 VARCHAR(10) NULL,
		bankbranch11 VARCHAR(5) NULL,
		bankacnumber11 VARCHAR(20) NULL,
		bankcode12 VARCHAR(10) NULL,
		bankbranch12 VARCHAR(5) NULL,
		bankacnumber12 VARCHAR(20) NULL,
		createdby VARCHAR(20) NULL,
		datecreated DATETIME NULL
	);
	
	-- Insert data from permanent table
	INSERT INTO py_TEMP_payhistory 
	SELECT * 
	FROM hicaddata.py_payhistory 
	WHERE his_empno = p_tempno;
	
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_generate_combined_payslip` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_generate_combined_payslip`(
    IN p_empnumber VARCHAR(15),
    IN p_lastno VARCHAR(15),
    IN p_period VARCHAR(6),
    IN p_payrollclass VARCHAR(2),
    IN p_username VARCHAR(50),
    IN p_printind CHAR(1)
)
BEGIN
    DECLARE v_year VARCHAR(4);
    DECLARE v_monthnum INT;
    DECLARE v_monthdesc VARCHAR(15);
    DECLARE v_currentmth INT;
    DECLARE v_iscurrentperiod TINYINT(1);
    
    -- Extract year and month
    SET v_year = SUBSTRING(p_period, 1, 4);
    SET v_monthnum = CAST(SUBSTRING(p_period, 5, 2) AS UNSIGNED);
    
    -- Get month description
    SET v_monthdesc = (SELECT mthdesc FROM hicaddata.ac_months WHERE cmonth = v_monthnum LIMIT 1);
    
    -- Get current processing month
    SET v_currentmth = (SELECT mth FROM py_stdrate WHERE type = 'BT05' LIMIT 1);
    
    -- Is this current period?
    SET v_iscurrentperiod = IF(v_monthnum = v_currentmth, 1, 0);
    
    -- Clear previous payslip data for this user/period
    DELETE FROM py_webpayslip 
    WHERE work_station = p_username AND ord = v_year AND desc1 = v_monthdesc;
    
    -- Create temp table of employees to process
    DROP TEMPORARY TABLE IF EXISTS temp_employees;
    CREATE TEMPORARY TABLE temp_employees AS
    SELECT 
        e.EMPL_ID,
        e.Surname,
        e.othername,
        IFNULL(e.Title, 'Mr.') as Title,
        e.gradelevel,
        e.BankACNumber,
        e.bankcode,
        IFNULL(e.nsitfcode, '') as nsitfcode,
        e.pfacode,
        IFNULL(e.factory, '0') as factory,
        IFNULL(e.location, '0') as location,
        e.Email,
        IFNULL(bl.busdesc, '') as factname,
        IFNULL(cc.unitdesc, '') as deptname,
        IFNULL((SELECT bankname FROM hicaddata.py_bank WHERE bankcode = e.bankcode ORDER BY branchcode DESC LIMIT 1), '') as bankname,
        IFNULL(pfa.pfadesc, '') as pfaname
    FROM hicaddata.hr_employees e
    LEFT JOIN hicaddata.ac_businessline bl ON bl.busline = TRIM(e.factory)
    LEFT JOIN hicaddata.ac_costcentre cc ON cc.unitcode = TRIM(e.location)
    LEFT JOIN hicaddata.py_pfa pfa ON pfa.pfacode = e.pfacode
    WHERE e.payrollclass = p_payrollclass
      AND (
          -- Active employees (no dateleft and no exittype)
          (IFNULL(LENGTH(e.dateleft), 0) = 0 AND IFNULL(LENGTH(e.exittype), 0) = 0)
          OR
          -- Ex-employees who were still active during the requested period
          e.dateleft >= CONCAT(p_period, '01')
      )
      AND (p_printind = '0' OR (e.EMPL_ID >= p_empnumber AND e.EMPL_ID <= p_lastno));
    
    CREATE INDEX idx_empid ON temp_employees(EMPL_ID);
    
    -- ==================================
    -- CURRENT PERIOD BRANCH
    -- ==================================
    IF v_iscurrentperiod = 1 THEN
 
        -- IPPIS DEDUP: CURRENT PERIOD
        DROP TEMPORARY TABLE IF EXISTS temp_ippis_dedup;
        CREATE TEMPORARY TABLE temp_ippis_dedup AS
        SELECT 
            ip.numb,
            ip.type,
            LEFT(ip.bp, 30) as bp,
            ip.bpc,
            ip.bpa,
            MAX(ip.bpm) as bpm,
            CASE 
                WHEN ip.bpc IN ('PR', 'PL') THEN MAX(IFNULL(mpd.nmth, 0))
                ELSE 0
            END as lmth,
            CASE 
                WHEN ip.bpc IN ('PR', 'PL') AND MAX(IFNULL(mpd.nmth, 0)) > 0 
                THEN MAX(IFNULL(mpd.totamtpayable, 0))
                ELSE 0
            END as lbal,
            CASE 
                WHEN ip.bpc = 'BP' THEN 1
                WHEN ip.bpc = 'PT' THEN 2
                WHEN ip.bpc IN ('PR', 'PL') THEN 3
                ELSE 4 
            END as sort_order
        FROM py_ipis_payhistory ip
        LEFT JOIN py_masterpayded mpd 
            ON mpd.his_empno = ip.numb 
            AND mpd.his_type = ip.type
            AND ip.bpc IN ('PR', 'PL')
        WHERE ip.period = p_period
          AND ip.numb IN (SELECT EMPL_ID FROM temp_employees)
        GROUP BY ip.numb, ip.type, LEFT(ip.bp, 30), ip.bpc, ip.bpa;
        
        CREATE INDEX idx_ippis_numb ON temp_ippis_dedup(numb);
 
        -- Insert IPPIS records (current period)
        INSERT INTO py_webpayslip (
            work_station, numb, bpm, bp, bpc, bpa, source, desc1, ord, tpcoy,
            gradetype, nsitfcode, Title, factory, tpaddr, Location, surname, 
            othername, nsitf, Email, payclass, bankname, bankacnumber, 
            gradelevel, lmth, lbal, ippis
        )
        SELECT 
            p_username,
            e.EMPL_ID,
            ip.bpm,
            ip.bp,
            ip.bpc,
            ip.bpa,
            'IPPIS',
            v_monthdesc,
            v_year,
            CONCAT(v_monthdesc, ',', v_year),
            'Yes',
            e.nsitfcode,
            e.Title,
            e.factname,
            e.factname,
            e.deptname,
            e.Surname,
            e.othername,
            e.pfaname,
            e.Email,
            p_payrollclass,
            e.bankname,
            e.BankACNumber,
            e.gradelevel,
            ip.lmth,
            ip.lbal,
            'Yes'
        FROM temp_employees e
        INNER JOIN temp_ippis_dedup ip ON ip.numb = e.EMPL_ID
        ORDER BY e.EMPL_ID, ip.sort_order, ip.type;
 
        -- Materialize IPPIS employee list and type list BEFORE navy dedup
        -- so the navy query can reference temp_ippis_emps for the ipis flag override
        DROP TEMPORARY TABLE IF EXISTS temp_ippis_emps;
        CREATE TEMPORARY TABLE temp_ippis_emps AS
        SELECT DISTINCT numb FROM temp_ippis_dedup;
        CREATE INDEX idx_ie_numb ON temp_ippis_emps(numb);
 
        DROP TEMPORARY TABLE IF EXISTS temp_ippis_types;
        CREATE TEMPORARY TABLE temp_ippis_types AS
        SELECT DISTINCT numb, type FROM temp_ippis_dedup;
        CREATE INDEX idx_it_numb_type ON temp_ippis_types(numb, type);
 
        -- NAVY: current period dedup
        -- For employees WITH IPPIS records: exclude ipis-flagged types (they come from IPPIS)
        -- For employees WITHOUT IPPIS records: include ALL types regardless of ipis flag
        DROP TEMPORARY TABLE IF EXISTS temp_navy_current_dedup;
        CREATE TEMPORARY TABLE temp_navy_current_dedup AS
        SELECT 
            mpd.his_empno,
            mpd.his_type,
            LEFT(pet.elmdesc, 30) as elmdesc,
            MAX(mpd.amtthismth) as amtthismth,
            CASE 
                WHEN LEFT(mpd.his_type, 2) IN ('BP', 'BT') THEN 'BP'
                WHEN LEFT(mpd.his_type, 2) = 'PT' THEN 'PT'
                WHEN LEFT(mpd.his_type, 2) IN ('PR', 'PL') THEN 'PR'
                ELSE 'OT'
            END as bpc,
            CASE 
                WHEN LEFT(mpd.his_type, 2) IN ('BP', 'BT') THEN 'TAXABLE PAYMENT'
                WHEN LEFT(mpd.his_type, 2) = 'PT' THEN 'NON-TAXABLE PAYMENT'
                WHEN LEFT(mpd.his_type, 2) IN ('PR', 'PL') THEN 'DEDUCTIONS'
                ELSE 'OTHER'
            END as bpa,
            CASE 
                WHEN LEFT(mpd.his_type, 2) IN ('BP', 'BT', 'PT') THEN 0
                ELSE MAX(IFNULL(mpd.nmth, 0))
            END as lmth,
            CASE 
                WHEN LEFT(mpd.his_type, 2) IN ('BP', 'BT', 'PT') THEN 0
                WHEN MAX(IFNULL(mpd.nmth, 0)) = 0 THEN 0
                ELSE MAX(IFNULL(mpd.totamtpayable, 0))
            END as lbal,
            CASE 
                WHEN LEFT(mpd.his_type, 2) IN ('BP', 'BT') THEN 1
                WHEN LEFT(mpd.his_type, 2) = 'PT' THEN 2
                WHEN LEFT(mpd.his_type, 2) IN ('PR', 'PL') THEN 3
                ELSE 4 
            END as sort_order
        FROM py_masterpayded mpd
        INNER JOIN py_elementtype pet ON mpd.his_type = pet.paymenttype
        INNER JOIN py_mastercum mc ON mc.his_empno = mpd.his_empno AND mc.his_type = v_currentmth
        WHERE mpd.his_empno IN (SELECT EMPL_ID FROM temp_employees)
          AND mpd.amtthismth > 0
          AND LEFT(mpd.his_type, 2) <> 'FP'
          AND (
              IFNULL(pet.ipis, 'No') <> 'Yes'
              OR mpd.his_empno NOT IN (SELECT numb FROM temp_ippis_emps)
          )
          AND mc.his_netmth IS NOT NULL
        GROUP BY mpd.his_empno, mpd.his_type, LEFT(pet.elmdesc, 30);
 
        CREATE INDEX idx_navy_empno ON temp_navy_current_dedup(his_empno);
 
        -- Insert NAVY records:
        -- For employees WITH IPPIS records: insert only non-IPPIS types (covered by LEFT JOIN filter below)
        -- For employees WITHOUT IPPIS records: insert all their NAVY records (fallback)
        INSERT INTO py_webpayslip (
            work_station, numb, bpm, bp, bpc, bpa, source, desc1, ord, tpcoy,
            gradetype, nsitfcode, Title, factory, tpaddr, Location, surname, 
            othername, nsitf, Email, payclass, bankname, bankacnumber, 
            gradelevel, lmth, lbal, ippis
        )
        SELECT 
            p_username,
            e.EMPL_ID,
            n.amtthismth,
            n.elmdesc,
            n.bpc,
            n.bpa,
            'NAVY',
            v_monthdesc,
            v_year,
            CONCAT(v_monthdesc, ',', v_year),
            'No',
            e.nsitfcode,
            e.Title,
            e.factname,
            e.factname,
            e.deptname,
            e.Surname,
            e.othername,
            e.pfaname,
            e.Email,
            p_payrollclass,
            e.bankname,
            e.BankACNumber,
            e.gradelevel,
            n.lmth,
            n.lbal,
            'No'
        FROM temp_employees e
        INNER JOIN temp_navy_current_dedup n ON n.his_empno = e.EMPL_ID
        LEFT JOIN temp_ippis_emps ie ON ie.numb = e.EMPL_ID
        LEFT JOIN temp_ippis_types it ON it.numb = e.EMPL_ID AND it.type = n.his_type
        WHERE (
            ie.numb IS NULL    -- no IPPIS records at all → full NAVY fallback
            OR it.type IS NULL -- has IPPIS but this type not covered → insert NAVY
        )
        ORDER BY e.EMPL_ID, n.sort_order, n.his_type;
        
    ELSE
        -- ==================================
        -- HISTORICAL PERIOD BRANCH
        -- ==================================
 
        -- IPPIS DEDUP: HISTORICAL PERIOD
        DROP TEMPORARY TABLE IF EXISTS temp_ippis_dedup;
 
        SET @sql_ippis_hist = CONCAT(
            'CREATE TEMPORARY TABLE temp_ippis_dedup AS ',
            'SELECT ',
            '  ip.numb, ',
            '  ip.type, ',
            '  LEFT(ip.bp, 30) as bp, ',
            '  ip.bpc, ',
            '  ip.bpa, ',
            '  MAX(ip.bpm) as bpm, ',
            '  CASE ',
            '    WHEN ip.bpc IN (''PR'', ''PL'') THEN MAX(IFNULL(ph.nmth', v_monthnum, ', 0)) ',
            '    ELSE 0 ',
            '  END as lmth, ',
            '  CASE ',
            '    WHEN ip.bpc IN (''PR'', ''PL'') AND MAX(IFNULL(ph.nmth', v_monthnum, ', 0)) > 0 ',
            '    THEN MAX(IFNULL(ph.totamtpayable', v_monthnum, ', 0)) ',
            '    ELSE 0 ',
            '  END as lbal, ',
            '  CASE ',
            '    WHEN ip.bpc = ''BP'' THEN 1 ',
            '    WHEN ip.bpc = ''PT'' THEN 2 ',
            '    WHEN ip.bpc IN (''PR'', ''PL'') THEN 3 ',
            '    ELSE 4 ',
            '  END as sort_order ',
            'FROM py_ipis_payhistory ip ',
            'LEFT JOIN py_payhistory ph ',
            '    ON ph.his_empno = ip.numb ',
            '    AND ph.his_type = ip.type ',
            '    AND ph.his_year = ''', v_year, ''' ',
            '    AND ip.bpc IN (''PR'', ''PL'') ',
            'WHERE ip.period = ''', p_period, ''' ',
            '  AND ip.numb IN (SELECT EMPL_ID FROM temp_employees) ',
            'GROUP BY ip.numb, ip.type, LEFT(ip.bp, 30), ip.bpc, ip.bpa'
        );
 
        PREPARE stmt_ippis_hist FROM @sql_ippis_hist;
        EXECUTE stmt_ippis_hist;
        DEALLOCATE PREPARE stmt_ippis_hist;
 
        CREATE INDEX idx_ippis_numb ON temp_ippis_dedup(numb);
 
        -- Materialize IPPIS employee list and type list BEFORE building navy dedup
        -- so the navy query can reference temp_ippis_emps for the ipis flag override
        DROP TEMPORARY TABLE IF EXISTS temp_ippis_emps;
        CREATE TEMPORARY TABLE temp_ippis_emps AS
        SELECT DISTINCT numb FROM temp_ippis_dedup;
        CREATE INDEX idx_ie_numb ON temp_ippis_emps(numb);
 
        DROP TEMPORARY TABLE IF EXISTS temp_ippis_types;
        CREATE TEMPORARY TABLE temp_ippis_types AS
        SELECT DISTINCT numb, type FROM temp_ippis_dedup;
        CREATE INDEX idx_it_numb_type ON temp_ippis_types(numb, type);
 
        -- Insert IPPIS records (historical period)
        INSERT INTO py_webpayslip (
            work_station, numb, bpm, bp, bpc, bpa, source, desc1, ord, tpcoy,
            gradetype, nsitfcode, Title, factory, tpaddr, Location, surname, 
            othername, nsitf, Email, payclass, bankname, bankacnumber, 
            gradelevel, lmth, lbal, ippis
        )
        SELECT 
            p_username,
            e.EMPL_ID,
            ip.bpm,
            ip.bp,
            ip.bpc,
            ip.bpa,
            'IPPIS',
            v_monthdesc,
            v_year,
            CONCAT(v_monthdesc, ',', v_year),
            'Yes',
            e.nsitfcode,
            e.Title,
            e.factname,
            e.factname,
            e.deptname,
            e.Surname,
            e.othername,
            e.pfaname,
            e.Email,
            p_payrollclass,
            e.bankname,
            e.BankACNumber,
            e.gradelevel,
            ip.lmth,
            ip.lbal,
            'Yes'
        FROM temp_employees e
        INNER JOIN temp_ippis_dedup ip ON ip.numb = e.EMPL_ID
        ORDER BY e.EMPL_ID, ip.sort_order, ip.type;
 
        -- PY01 bank details for historical period
        DROP TEMPORARY TABLE IF EXISTS temp_hist_bank_details;
        
        SET @sql_bank_details = CONCAT(
            'CREATE TEMPORARY TABLE temp_hist_bank_details AS ',
            'SELECT ',
            '  his_empno, ',
            '  IFNULL(bankcode', v_monthnum, ', '''') as hist_bankcode, ',
            '  IFNULL(bankacnumber', v_monthnum, ', '''') as hist_bankacno ',
            'FROM py_payhistory ',
            'WHERE his_empno IN (SELECT EMPL_ID FROM temp_employees) ',
            '  AND his_year = ''', v_year, ''' ',
            '  AND his_type = ''PY01'''
        );
        
        PREPARE stmt_bank_details FROM @sql_bank_details;
        EXECUTE stmt_bank_details;
        DEALLOCATE PREPARE stmt_bank_details;
        
        CREATE INDEX idx_bank_empno ON temp_hist_bank_details(his_empno);
        
        -- NAVY historical dedup
        DROP TEMPORARY TABLE IF EXISTS temp_navy_hist_dedup;
        
        SET @sql_hist = CONCAT(
            'CREATE TEMPORARY TABLE temp_navy_hist_dedup AS ',
            'SELECT ',
            '  ph.his_empno, ',
            '  ph.his_type, ',
            '  LEFT(pet.elmdesc, 30) as elmdesc, ',
            '  MAX(ph.amtthismth', v_monthnum, ') as amtthismth, ',
            '  CASE ',
            '    WHEN LEFT(ph.his_type, 2) IN (''BP'', ''BT'') THEN ''BP'' ',
            '    WHEN LEFT(ph.his_type, 2) = ''PT'' THEN ''PT'' ',
            '    WHEN LEFT(ph.his_type, 2) IN (''PR'', ''PL'') THEN ''PR'' ',
            '    ELSE ''OT'' ',
            '  END as bpc, ',
            '  CASE ',
            '    WHEN LEFT(ph.his_type, 2) IN (''BP'', ''BT'') THEN ''TAXABLE PAYMENT'' ',
            '    WHEN LEFT(ph.his_type, 2) = ''PT'' THEN ''NON-TAXABLE PAYMENT'' ',
            '    WHEN LEFT(ph.his_type, 2) IN (''PR'', ''PL'') THEN ''DEDUCTIONS'' ',
            '    ELSE ''OTHER'' ',
            '  END as bpa, ',
            '  CASE ',
            '    WHEN LEFT(ph.his_type, 2) IN (''BP'', ''BT'', ''PT'') THEN 0 ',
            '    ELSE MAX(IFNULL(ph.nmth', v_monthnum, ', 0)) ',
            '  END as lmth, ',
            '  CASE ',
            '    WHEN LEFT(ph.his_type, 2) IN (''BP'', ''BT'', ''PT'') THEN 0 ',
            '    WHEN MAX(IFNULL(ph.nmth', v_monthnum, ', 0)) = 0 THEN 0 ',
            '    ELSE MAX(IFNULL(ph.totamtpayable', v_monthnum, ', 0)) ',
            '  END as lbal, ',
            '  CASE ',
            '    WHEN LEFT(ph.his_type, 2) IN (''BP'', ''BT'') THEN 1 ',
            '    WHEN LEFT(ph.his_type, 2) = ''PT'' THEN 2 ',
            '    WHEN LEFT(ph.his_type, 2) IN (''PR'', ''PL'') THEN 3 ',
            '    ELSE 4 ',
            '  END as sort_order ',
            'FROM py_payhistory ph ',
            'INNER JOIN py_elementtype pet ON ph.his_type = pet.paymenttype ',
            'WHERE ph.his_empno IN (SELECT EMPL_ID FROM temp_employees) ',
            '  AND ph.his_year = ''', v_year, ''' ',
            '  AND ph.his_type <> ''PY01'' ',
            '  AND IFNULL(ph.amtthismth', v_monthnum, ', 0) > 0 ',
            '  AND ( ',
            '    IFNULL(pet.ipis, ''No'') <> ''Yes'' ',
            '    OR ph.his_empno NOT IN (SELECT numb FROM temp_ippis_emps) ',
            '  ) ',
            'GROUP BY ph.his_empno, ph.his_type, LEFT(pet.elmdesc, 30)'
        );
        
        PREPARE stmt_create_hist FROM @sql_hist;
        EXECUTE stmt_create_hist;
        DEALLOCATE PREPARE stmt_create_hist;
        
        CREATE INDEX idx_hist_empno ON temp_navy_hist_dedup(his_empno);
 
        -- Insert historical NAVY records with fallback logic
        INSERT INTO py_webpayslip (
            work_station, numb, bpm, bp, bpc, bpa, source, desc1, ord, tpcoy,
            gradetype, nsitfcode, Title, factory, tpaddr, Location, surname, 
            othername, nsitf, Email, payclass, bankname, bankacnumber, 
            gradelevel, lmth, lbal, ippis
        )
        SELECT 
            p_username,
            e.EMPL_ID,
            n.amtthismth,
            n.elmdesc,
            n.bpc,
            n.bpa,
            'NAVY',
            v_monthdesc,
            v_year,
            CONCAT(v_monthdesc, ',', v_year),
            'No',
            e.nsitfcode,
            e.Title,
            e.factname,
            e.factname,
            e.deptname,
            e.Surname,
            e.othername,
            e.pfaname,
            e.Email,
            p_payrollclass,
            CASE 
                WHEN bd.hist_bankcode IS NOT NULL AND bd.hist_bankcode <> '' AND bd.hist_bankcode <> '0' 
                THEN IFNULL((SELECT bankname FROM hicaddata.py_bank WHERE bankcode = bd.hist_bankcode ORDER BY branchcode DESC LIMIT 1), e.bankname)
                ELSE e.bankname
            END,
            CASE 
                WHEN bd.hist_bankacno IS NOT NULL AND bd.hist_bankacno <> '' AND bd.hist_bankacno <> '0'
                THEN bd.hist_bankacno
                ELSE e.BankACNumber
            END,
            e.gradelevel,
            n.lmth,
            n.lbal,
            'No'
        FROM temp_employees e
        INNER JOIN temp_navy_hist_dedup n ON n.his_empno = e.EMPL_ID
        LEFT JOIN temp_hist_bank_details bd ON bd.his_empno = e.EMPL_ID
        LEFT JOIN temp_ippis_emps ie ON ie.numb = e.EMPL_ID
        LEFT JOIN temp_ippis_types it ON it.numb = e.EMPL_ID AND it.type = n.his_type
        WHERE (
            ie.numb IS NULL    -- no IPPIS records at all → full NAVY fallback
            OR it.type IS NULL -- has IPPIS but this type not covered → insert NAVY
        )
        ORDER BY e.EMPL_ID, n.sort_order, n.his_type;
    END IF;
    
    -- Cleanup
    DROP TEMPORARY TABLE IF EXISTS temp_employees;
    DROP TEMPORARY TABLE IF EXISTS temp_ippis_dedup;
    DROP TEMPORARY TABLE IF EXISTS temp_ippis_emps;
    DROP TEMPORARY TABLE IF EXISTS temp_ippis_types;
    DROP TEMPORARY TABLE IF EXISTS temp_navy_current_dedup;
    DROP TEMPORARY TABLE IF EXISTS temp_navy_hist_dedup;
    DROP TEMPORARY TABLE IF EXISTS temp_hist_bank_details;
    
    -- Return summary
    SELECT 
        COUNT(DISTINCT numb) as total_employees,
        COUNT(*) as total_records,
        SUM(CASE WHEN source = 'IPPIS' THEN 1 ELSE 0 END) as ippis_records,
        SUM(CASE WHEN source = 'NAVY' THEN 1 ELSE 0 END) as navy_records
    FROM py_webpayslip
    WHERE work_station = p_username AND ord = v_year AND desc1 = v_monthdesc;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_generate_payregister` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_generate_payregister`(
    IN p_empnumber    VARCHAR(15),
    IN p_lastno       VARCHAR(15),
    IN p_period       VARCHAR(6),
    IN p_payrollclass VARCHAR(2),
    IN p_username     VARCHAR(50),
    IN p_printind     CHAR(1),
    IN p_useippis     CHAR(1)
)
BEGIN
    DECLARE v_year            VARCHAR(4);
    DECLARE v_month           INT;
    DECLARE v_currentmth      INT;
    DECLARE v_iscurrentperiod TINYINT(1);
    DECLARE v_ippis_count     INT DEFAULT 0;
    DECLARE v_effective_ippis CHAR(1);

    -- -----------------------------------------------------------------------
    -- Validate period
    -- -----------------------------------------------------------------------
    SET v_year  = SUBSTRING(p_period, 1, 4);
    SET v_month = CAST(SUBSTRING(p_period, 5, 2) AS UNSIGNED);

    IF v_month < 1 OR v_month > 12 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Invalid period. Month must be between 01 and 12.';
    END IF;

    -- -----------------------------------------------------------------------
    -- Determine if current period
    -- -----------------------------------------------------------------------
    SET v_currentmth      = (SELECT mth FROM py_stdrate WHERE type = 'BT05' LIMIT 1);
    SET v_iscurrentperiod = IF(v_month = v_currentmth, 1, 0);

    -- -----------------------------------------------------------------------
    -- Check IPPIS availability for the period
    -- -----------------------------------------------------------------------
    SET v_effective_ippis = p_useippis;

    IF p_useippis = 'Y' THEN
        SELECT COUNT(*) INTO v_ippis_count
        FROM py_ipis_payhistory
        WHERE period = p_period
        LIMIT 1;

        IF v_ippis_count = 0 THEN
            SET v_effective_ippis = 'N';
            SIGNAL SQLSTATE '01000'
                SET MESSAGE_TEXT = 'No IPPIS records found for selected period. NAVY records will be used.';
        END IF;
    END IF;

    -- -----------------------------------------------------------------------
    -- Clear previous results for this user / period
    -- -----------------------------------------------------------------------
    DELETE FROM py_webpayregister
    WHERE work_station = p_username
      AND period       = p_period
      AND payclass     = p_payrollclass;

    -- -----------------------------------------------------------------------
    -- Build employee temp table
    -- -----------------------------------------------------------------------
    DROP TEMPORARY TABLE IF EXISTS temp_pr_employees;
    CREATE TEMPORARY TABLE temp_pr_employees AS
    SELECT
        e.EMPL_ID,
        e.Surname,
        e.othername,
        CONCAT(
            e.Surname, ' ',
            IFNULL(e.othername, '')
        ) AS fullname,
        IFNULL(e.Title,    'Mr.')  AS title,
        e.gradelevel,
        e.payrollclass,
        IFNULL(e.factory,  '0')   AS factory,
        IFNULL(e.location, '0')   AS location,
        IFNULL(bl.busdesc, '')    AS factname,
        IFNULL(cc.unitdesc, '')   AS deptname
    FROM hicaddata.hr_employees e
    LEFT JOIN hicaddata.ac_businessline bl ON bl.busline  = TRIM(e.factory)
    LEFT JOIN hicaddata.ac_costcentre   cc ON cc.unitcode = TRIM(e.location)
    WHERE e.payrollclass = p_payrollclass
      AND IFNULL(LENGTH(e.dateleft), 0) = 0
      AND (
            p_printind = '0'
            OR (e.EMPL_ID >= p_empnumber AND e.EMPL_ID <= p_lastno)
          );

    CREATE INDEX idx_pr_empid ON temp_pr_employees(EMPL_ID);

    -- -----------------------------------------------------------------------
    -- Staging table
    -- -----------------------------------------------------------------------
    DROP TEMPORARY TABLE IF EXISTS temp_pr_staging;
    CREATE TEMPORARY TABLE temp_pr_staging (
        numb        VARCHAR(15),
        his_type    VARCHAR(10),
        description VARCHAR(30),
        bpc         VARCHAR(2),
        bpa         VARCHAR(25),
        source      VARCHAR(5),
        amount      DECIMAL(15,2) DEFAULT 0,
        col_order   INT DEFAULT 0,
        PRIMARY KEY (numb, his_type)
    );

    -- =======================================================================
    -- CURRENT PERIOD BRANCH
    -- =======================================================================
    IF v_iscurrentperiod = 1 THEN

        -- ── Build NAVY temp from py_masterpayded ─────────────────────────────
        DROP TEMPORARY TABLE IF EXISTS temp_pr_navy;
        CREATE TEMPORARY TABLE temp_pr_navy AS
        SELECT
            mpd.his_empno,
            mpd.his_type,
            LEFT(pet.elmdesc, 30)  AS elmdesc,
            mpd.amtthismth         AS amt,
            CASE
                WHEN LEFT(mpd.his_type, 2) IN ('BP', 'BT') THEN 'BP'
                WHEN LEFT(mpd.his_type, 2) = 'PT'          THEN 'PT'
                WHEN LEFT(mpd.his_type, 2) IN ('PR', 'PL') THEN 'PR'
                ELSE 'OT'
            END AS bpc,
            CASE
                WHEN LEFT(mpd.his_type, 2) IN ('BP', 'BT') THEN 'TAXABLE PAYMENT'
                WHEN LEFT(mpd.his_type, 2) = 'PT'          THEN 'NON-TAXABLE PAYMENT'
                WHEN LEFT(mpd.his_type, 2) IN ('PR', 'PL') THEN 'DEDUCTIONS'
                ELSE 'OTHER'
            END AS bpa
        FROM py_masterpayded mpd
        INNER JOIN py_elementtype pet ON pet.paymenttype = mpd.his_type
        WHERE mpd.his_empno IN (SELECT EMPL_ID FROM temp_pr_employees)
          AND mpd.amtthismth > 0
          AND mpd.his_type <> 'PY01'
          AND LEFT(mpd.his_type, 2) <> 'FP'
          AND (v_effective_ippis = 'N' OR IFNULL(pet.ipis, 'No') <> 'Yes');

        CREATE INDEX idx_prn_empno ON temp_pr_navy(his_empno);

        -- ── IPPIS path (current period) ──────────────────────────────────────
        IF v_effective_ippis = 'Y' THEN

            DROP TEMPORARY TABLE IF EXISTS temp_pr_ippis;
            CREATE TEMPORARY TABLE temp_pr_ippis AS
            SELECT
                ip.numb                                            AS his_empno,
                ip.type                                            AS his_type,
                LEFT(ip.bp, 30)                                    AS elmdesc,
                MAX(ip.bpm)                                        AS amt,
                CASE WHEN ip.bpc = 'PL' THEN 'PR' ELSE ip.bpc END AS bpc,
                CASE
                    WHEN ip.bpc IN ('PL', 'PR') THEN 'DEDUCTIONS'
                    WHEN ip.bpc IN ('BP', 'BT') THEN 'TAXABLE PAYMENT'
                    WHEN ip.bpc = 'PT'          THEN 'NON-TAXABLE PAYMENT'
                    ELSE IFNULL(ip.bpa, 'OTHER')
                END AS bpa
            FROM py_ipis_payhistory ip
            WHERE ip.period = p_period
              AND ip.numb IN (SELECT EMPL_ID FROM temp_pr_employees)
            GROUP BY ip.numb, ip.type, LEFT(ip.bp, 30), ip.bpc, ip.bpa;

            CREATE INDEX idx_pri_empno ON temp_pr_ippis(his_empno);

            DROP TEMPORARY TABLE IF EXISTS temp_pri_emps;
            CREATE TEMPORARY TABLE temp_pri_emps AS
            SELECT DISTINCT his_empno FROM temp_pr_ippis;
            CREATE INDEX idx_prie_empno ON temp_pri_emps(his_empno);

            DROP TEMPORARY TABLE IF EXISTS temp_pri_types;
            CREATE TEMPORARY TABLE temp_pri_types AS
            SELECT DISTINCT his_empno, his_type FROM temp_pr_ippis;
            CREATE INDEX idx_prit ON temp_pri_types(his_empno, his_type);

            -- IPPIS into staging
            INSERT INTO temp_pr_staging (numb, his_type, description, bpc, bpa, source, amount)
            SELECT ip.his_empno, ip.his_type, ip.elmdesc, ip.bpc, ip.bpa, 'IPPIS', ip.amt
            FROM temp_pr_ippis ip
            ON DUPLICATE KEY UPDATE
                amount = VALUES(amount),
                source = CASE WHEN source = 'NAVY' THEN 'BOTH' ELSE source END;

            -- NAVY fallback — only employees/types not covered by IPPIS
            INSERT INTO temp_pr_staging (numb, his_type, description, bpc, bpa, source, amount)
            SELECT pn.his_empno, pn.his_type, pn.elmdesc, pn.bpc, pn.bpa, 'NAVY', pn.amt
            FROM temp_pr_navy pn
            LEFT JOIN temp_pri_emps  pie ON pie.his_empno = pn.his_empno
            LEFT JOIN temp_pri_types pit ON pit.his_empno = pn.his_empno
                                        AND pit.his_type  = pn.his_type
            WHERE pie.his_empno IS NULL
               OR pit.his_type  IS NULL
            ON DUPLICATE KEY UPDATE amount = VALUES(amount);

            DROP TEMPORARY TABLE IF EXISTS temp_pr_ippis;
            DROP TEMPORARY TABLE IF EXISTS temp_pri_emps;
            DROP TEMPORARY TABLE IF EXISTS temp_pri_types;

        ELSE
            -- NAVY only (current period)
            INSERT INTO temp_pr_staging (numb, his_type, description, bpc, bpa, source, amount)
            SELECT pn.his_empno, pn.his_type, pn.elmdesc, pn.bpc, pn.bpa, 'NAVY', pn.amt
            FROM temp_pr_navy pn
            ON DUPLICATE KEY UPDATE amount = VALUES(amount);

        END IF;

        DROP TEMPORARY TABLE IF EXISTS temp_pr_navy;

    -- =======================================================================
    -- HISTORICAL PERIOD BRANCH
    -- =======================================================================
    ELSE

        -- ── STEP A: Pull NAVY amounts from py_payhistory ─────────────────────
        DROP TEMPORARY TABLE IF EXISTS temp_pr_navy;

        SET @sql_navy = CONCAT(
            'CREATE TEMPORARY TABLE temp_pr_navy AS ',
            'SELECT ',
            '  ph.his_empno, ',
            '  ph.his_type, ',
            '  LEFT(pet.elmdesc, 30)            AS elmdesc, ',
            '  IFNULL(ph.amtthismth', v_month, ', 0) AS amt, ',
            '  CASE ',
            '    WHEN LEFT(ph.his_type, 2) IN (''BP'', ''BT'') THEN ''BP'' ',
            '    WHEN LEFT(ph.his_type, 2) = ''PT''            THEN ''PT'' ',
            '    WHEN LEFT(ph.his_type, 2) IN (''PR'', ''PL'') THEN ''PR'' ',
            '    ELSE ''OT'' ',
            '  END AS bpc, ',
            '  CASE ',
            '    WHEN LEFT(ph.his_type, 2) IN (''BP'', ''BT'') THEN ''TAXABLE PAYMENT'' ',
            '    WHEN LEFT(ph.his_type, 2) = ''PT''            THEN ''NON-TAXABLE PAYMENT'' ',
            '    WHEN LEFT(ph.his_type, 2) IN (''PR'', ''PL'') THEN ''DEDUCTIONS'' ',
            '    ELSE ''OTHER'' ',
            '  END AS bpa ',
            'FROM py_payhistory ph ',
            'INNER JOIN py_elementtype pet ON pet.paymenttype = ph.his_type ',
            'WHERE ph.his_empno IN (SELECT EMPL_ID FROM temp_pr_employees) ',
            '  AND ph.his_year  = ''', v_year, ''' ',
            '  AND ph.his_type <> ''PY01'' ',
            '  AND IFNULL(ph.amtthismth', v_month, ', 0) > 0 ',
            '  AND LEFT(ph.his_type, 2) <> ''FP'' ',
            IF(v_effective_ippis = 'Y',
               '  AND IFNULL(pet.ipis, ''No'') <> ''Yes'' ',
               ''),
            'GROUP BY ph.his_empno, ph.his_type, LEFT(pet.elmdesc, 30)'
        );

        PREPARE stmt_navy FROM @sql_navy;
        EXECUTE stmt_navy;
        DEALLOCATE PREPARE stmt_navy;

        CREATE INDEX idx_prn_empno ON temp_pr_navy(his_empno);

        -- ── STEP B: IPPIS path (historical) ─────────────────────────────────
        IF v_effective_ippis = 'Y' THEN

            DROP TEMPORARY TABLE IF EXISTS temp_pr_ippis;
            CREATE TEMPORARY TABLE temp_pr_ippis AS
            SELECT
                ip.numb                                            AS his_empno,
                ip.type                                            AS his_type,
                LEFT(ip.bp, 30)                                    AS elmdesc,
                MAX(ip.bpm)                                        AS amt,
                CASE WHEN ip.bpc = 'PL' THEN 'PR' ELSE ip.bpc END AS bpc,
                CASE
                    WHEN ip.bpc IN ('PL', 'PR') THEN 'DEDUCTIONS'
                    WHEN ip.bpc IN ('BP', 'BT') THEN 'TAXABLE PAYMENT'
                    WHEN ip.bpc = 'PT'          THEN 'NON-TAXABLE PAYMENT'
                    ELSE IFNULL(ip.bpa, 'OTHER')
                END AS bpa
            FROM py_ipis_payhistory ip
            WHERE ip.period = p_period
              AND ip.numb IN (SELECT EMPL_ID FROM temp_pr_employees)
            GROUP BY ip.numb, ip.type, LEFT(ip.bp, 30), ip.bpc, ip.bpa;

            CREATE INDEX idx_pri_empno ON temp_pr_ippis(his_empno);

            DROP TEMPORARY TABLE IF EXISTS temp_pri_emps;
            CREATE TEMPORARY TABLE temp_pri_emps AS
            SELECT DISTINCT his_empno FROM temp_pr_ippis;
            CREATE INDEX idx_prie_empno ON temp_pri_emps(his_empno);

            DROP TEMPORARY TABLE IF EXISTS temp_pri_types;
            CREATE TEMPORARY TABLE temp_pri_types AS
            SELECT DISTINCT his_empno, his_type FROM temp_pr_ippis;
            CREATE INDEX idx_prit ON temp_pri_types(his_empno, his_type);

            -- IPPIS into staging
            INSERT INTO temp_pr_staging (numb, his_type, description, bpc, bpa, source, amount)
            SELECT ip.his_empno, ip.his_type, ip.elmdesc, ip.bpc, ip.bpa, 'IPPIS', ip.amt
            FROM temp_pr_ippis ip
            ON DUPLICATE KEY UPDATE
                amount = VALUES(amount),
                source = CASE WHEN source = 'NAVY' THEN 'BOTH' ELSE source END;

            -- NAVY fallback
            INSERT INTO temp_pr_staging (numb, his_type, description, bpc, bpa, source, amount)
            SELECT pn.his_empno, pn.his_type, pn.elmdesc, pn.bpc, pn.bpa, 'NAVY', pn.amt
            FROM temp_pr_navy pn
            LEFT JOIN temp_pri_emps  pie ON pie.his_empno = pn.his_empno
            LEFT JOIN temp_pri_types pit ON pit.his_empno = pn.his_empno
                                        AND pit.his_type  = pn.his_type
            WHERE pie.his_empno IS NULL
               OR pit.his_type  IS NULL
            ON DUPLICATE KEY UPDATE amount = VALUES(amount);

            DROP TEMPORARY TABLE IF EXISTS temp_pr_ippis;
            DROP TEMPORARY TABLE IF EXISTS temp_pri_emps;
            DROP TEMPORARY TABLE IF EXISTS temp_pri_types;

        ELSE
            -- NAVY only (historical)
            INSERT INTO temp_pr_staging (numb, his_type, description, bpc, bpa, source, amount)
            SELECT pn.his_empno, pn.his_type, pn.elmdesc, pn.bpc, pn.bpa, 'NAVY', pn.amt
            FROM temp_pr_navy pn
            ON DUPLICATE KEY UPDATE amount = VALUES(amount);

        END IF;

        DROP TEMPORARY TABLE IF EXISTS temp_pr_navy;

    END IF;

    -- -----------------------------------------------------------------------
    -- Assign col_order on staging
    -- -----------------------------------------------------------------------
    UPDATE temp_pr_staging
    SET col_order = CASE
        WHEN bpc IN ('BP', 'BT') THEN 1000 + CAST(RIGHT(his_type, 2) AS UNSIGNED)
        WHEN bpc = 'PT'          THEN 2000 + CAST(RIGHT(his_type, 2) AS UNSIGNED)
        WHEN bpc = 'PR'          THEN 3000 + CAST(RIGHT(his_type, 2) AS UNSIGNED)
        ELSE                          4000 + CAST(RIGHT(his_type, 2) AS UNSIGNED)
    END;

    -- -----------------------------------------------------------------------
    -- Final insert into py_webpayregister
    -- -----------------------------------------------------------------------
    INSERT INTO py_webpayregister (
        work_station,
        period,
        payclass,
        serviceno,
        title,
        fullname,
        gradelevel,
        deptname,
        factname,
        his_type,
        description,
        bpc,
        bpa,
        source,
        amount,
        col_order
    )
    SELECT
        p_username,
        p_period,
        p_payrollclass,
        s.numb,
        e.title,
        e.fullname,
        e.gradelevel,
        e.deptname,
        e.factname,
        s.his_type,
        s.description,
        s.bpc,
        s.bpa,
        s.source,
        s.amount,
        s.col_order
    FROM temp_pr_staging s
    INNER JOIN temp_pr_employees e ON e.EMPL_ID = s.numb
    ORDER BY s.numb, s.col_order;

    -- -----------------------------------------------------------------------
    -- Populate column-header lookup
    -- -----------------------------------------------------------------------
    DELETE FROM py_webpayregister_cols
    WHERE work_station = p_username
      AND period       = p_period
      AND payclass     = p_payrollclass;

    INSERT INTO py_webpayregister_cols (
        work_station,
        period,
        payclass,
        his_type,
        description,
        bpc,
        bpa,
        col_order
    )
    SELECT DISTINCT
        p_username,
        p_period,
        p_payrollclass,
        his_type,
        description,
        bpc,
        bpa,
        col_order
    FROM py_webpayregister
    WHERE work_station = p_username
      AND period       = p_period
      AND payclass     = p_payrollclass
    ORDER BY col_order;

    -- -----------------------------------------------------------------------
    -- Cleanup
    -- -----------------------------------------------------------------------
    DROP TEMPORARY TABLE IF EXISTS temp_pr_employees;
    DROP TEMPORARY TABLE IF EXISTS temp_pr_staging;
    DROP TEMPORARY TABLE IF EXISTS temp_pr_navy;
    DROP TEMPORARY TABLE IF EXISTS temp_pr_ippis;
    DROP TEMPORARY TABLE IF EXISTS temp_pri_emps;
    DROP TEMPORARY TABLE IF EXISTS temp_pri_types;

    -- -----------------------------------------------------------------------
    -- Return summary
    -- -----------------------------------------------------------------------
    SELECT
        COUNT(DISTINCT serviceno)  AS total_employees,
        COUNT(*)                   AS total_records,
        SUM(CASE WHEN bpc IN ('BP', 'BT', 'PT') THEN amount ELSE 0 END) AS total_earnings,
        SUM(CASE WHEN bpc = 'PR'                THEN amount ELSE 0 END) AS total_deductions,
        p_period                   AS period_processed,
        p_payrollclass             AS payroll_class,
        v_effective_ippis          AS ippis_used,
        v_iscurrentperiod          AS is_current_period
    FROM py_webpayregister
    WHERE work_station = p_username
      AND period       = p_period
      AND payclass     = p_payrollclass;

END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_generate_salary_history` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_generate_salary_history`(
    IN p_empnumber   VARCHAR(15),
    IN p_lastno      VARCHAR(15),
    IN p_fromperiod  VARCHAR(6),   -- YYYYMM
    IN p_toperiod    VARCHAR(6),   -- YYYYMM
    IN p_payrollclass VARCHAR(2),
    IN p_username    VARCHAR(50),
    IN p_printind    CHAR(1),
    IN p_useippis    CHAR(1)       -- 'Y' or 'N'
)
BEGIN
    DECLARE v_fromyear   VARCHAR(4);
    DECLARE v_frommonth  INT;
    DECLARE v_toyear     VARCHAR(4);
    DECLARE v_tomonth    INT;
    DECLARE v_numperiods INT;
    DECLARE v_col        INT DEFAULT 1;
    DECLARE v_curyear    VARCHAR(4);
    DECLARE v_curmonth   INT;
    DECLARE v_curperiod  VARCHAR(6);
 
    -- Extract from/to year and month
    SET v_fromyear  = SUBSTRING(p_fromperiod, 1, 4);
    SET v_frommonth = CAST(SUBSTRING(p_fromperiod, 5, 2) AS UNSIGNED);
    SET v_toyear    = SUBSTRING(p_toperiod, 1, 4);
    SET v_tomonth   = CAST(SUBSTRING(p_toperiod, 5, 2) AS UNSIGNED);
 
    -- Calculate number of periods (max 12)
    SET v_numperiods = (CAST(v_toyear AS UNSIGNED) - CAST(v_fromyear AS UNSIGNED)) * 12
                     + (v_tomonth - v_frommonth) + 1;
 
    IF v_numperiods > 12 THEN
        SIGNAL SQLSTATE '45000' 
            SET MESSAGE_TEXT = 'Date range exceeds 12 months. Please select a range of up to 12 months.';
    END IF;
 
    IF v_numperiods < 1 THEN
        SIGNAL SQLSTATE '45000' 
            SET MESSAGE_TEXT = 'From period must be before or equal to To period.';
    END IF;
 
    -- Clear previous history data for this user/range
    DELETE FROM py_websalaryhistory
    WHERE work_station = p_username
      AND fromperiod = p_fromperiod
      AND toperiod = p_toperiod;
 
    -- Build employee temp table
    DROP TEMPORARY TABLE IF EXISTS temp_employees;
    CREATE TEMPORARY TABLE temp_employees AS
    SELECT 
        e.EMPL_ID,
        e.Surname,
        e.othername,
        IFNULL(e.Title, 'Mr.') as Title,
        e.gradelevel,
        e.BankACNumber,
        e.bankcode,
        IFNULL(e.nsitfcode, '') as nsitfcode,
        e.pfacode,
        IFNULL(e.factory, '0') as factory,
        IFNULL(e.location, '0') as location,
        e.Email,
        IFNULL(bl.busdesc, '') as factname,
        IFNULL(cc.unitdesc, '') as deptname,
        IFNULL((SELECT bankname FROM hicaddata.py_bank WHERE bankcode = e.bankcode ORDER BY branchcode DESC LIMIT 1), '') as bankname,
        IFNULL(pfa.pfadesc, '') as pfaname
    FROM hicaddata.hr_employees e
    LEFT JOIN hicaddata.ac_businessline bl ON bl.busline = TRIM(e.factory)
    LEFT JOIN hicaddata.ac_costcentre cc ON cc.unitcode = TRIM(e.location)
    LEFT JOIN hicaddata.py_pfa pfa ON pfa.pfacode = e.pfacode
    WHERE e.payrollclass = p_payrollclass
      AND IFNULL(LENGTH(e.dateleft), 0) = 0
      AND (p_printind = '0' OR (e.EMPL_ID >= p_empnumber AND e.EMPL_ID <= p_lastno));
 
    CREATE INDEX idx_empid ON temp_employees(EMPL_ID);
 
    -- -----------------------------------------------------------------------
    -- Build a staging table: one row per employee per payment type
    -- with amt1..amt12 filled per period column
    -- -----------------------------------------------------------------------
    DROP TEMPORARY TABLE IF EXISTS temp_hist_staging;
    CREATE TEMPORARY TABLE temp_hist_staging (
        numb        VARCHAR(15),
        his_type    VARCHAR(10),
        description VARCHAR(30),
        bpc         VARCHAR(2),
        bpa         VARCHAR(25),
        source      VARCHAR(5),
        amt1        DECIMAL(15,2) DEFAULT 0,
        amt2        DECIMAL(15,2) DEFAULT 0,
        amt3        DECIMAL(15,2) DEFAULT 0,
        amt4        DECIMAL(15,2) DEFAULT 0,
        amt5        DECIMAL(15,2) DEFAULT 0,
        amt6        DECIMAL(15,2) DEFAULT 0,
        amt7        DECIMAL(15,2) DEFAULT 0,
        amt8        DECIMAL(15,2) DEFAULT 0,
        amt9        DECIMAL(15,2) DEFAULT 0,
        amt10       DECIMAL(15,2) DEFAULT 0,
        amt11       DECIMAL(15,2) DEFAULT 0,
        amt12       DECIMAL(15,2) DEFAULT 0,
        PRIMARY KEY (numb, his_type)
    );
 
    -- -----------------------------------------------------------------------
    -- Loop through each period in range
    -- -----------------------------------------------------------------------
    SET v_col = 1;
    SET v_curyear  = v_fromyear;
    SET v_curmonth = v_frommonth;
 
    WHILE v_col <= v_numperiods DO
 
        SET v_curperiod = CONCAT(v_curyear, LPAD(v_curmonth, 2, '0'));
 
        -- ------------------------------------------------------------------
        -- STEP A: Get NAVY amounts for this period
        -- Always needed: either as primary source (p_useippis='N')
        -- or as fallback (p_useippis='Y')
        -- ------------------------------------------------------------------
        DROP TEMPORARY TABLE IF EXISTS temp_period_navy;
 
        SET @sql_navy = CONCAT(
            'CREATE TEMPORARY TABLE temp_period_navy AS ',
            'SELECT ',
            '  ph.his_empno, ',
            '  ph.his_type, ',
            '  LEFT(pet.elmdesc, 30) as elmdesc, ',
            '  IFNULL(ph.amtthismth', v_curmonth, ', 0) as amt, ',
            '  CASE ',
            '    WHEN LEFT(ph.his_type, 2) IN (''BP'', ''BT'') THEN ''BP'' ',
            '    WHEN LEFT(ph.his_type, 2) = ''PT'' THEN ''PT'' ',
            '    WHEN LEFT(ph.his_type, 2) IN (''PR'', ''PL'') THEN ''PR'' ',
            '    ELSE ''OT'' ',
            '  END as bpc, ',
            '  CASE ',
            '    WHEN LEFT(ph.his_type, 2) IN (''BP'', ''BT'') THEN ''TAXABLE PAYMENT'' ',
            '    WHEN LEFT(ph.his_type, 2) = ''PT'' THEN ''NON-TAXABLE PAYMENT'' ',
            '    WHEN LEFT(ph.his_type, 2) IN (''PR'', ''PL'') THEN ''DEDUCTIONS'' ',
            '    ELSE ''OTHER'' ',
            '  END as bpa ',
            'FROM py_payhistory ph ',
            'INNER JOIN py_elementtype pet ON ph.his_type = pet.paymenttype ',
            'WHERE ph.his_empno IN (SELECT EMPL_ID FROM temp_employees) ',
            '  AND ph.his_year = ''', v_curyear, ''' ',
            '  AND ph.his_type <> ''PY01'' ',
            '  AND IFNULL(ph.amtthismth', v_curmonth, ', 0) > 0 ',
            '  AND LEFT(ph.his_type, 2) <> ''FP'' ',
            IF(p_useippis = 'Y', '  AND IFNULL(pet.ipis, ''No'') <> ''Yes'' ', ''),
            'GROUP BY ph.his_empno, ph.his_type, LEFT(pet.elmdesc, 30)'
        );
 
        PREPARE stmt_navy FROM @sql_navy;
        EXECUTE stmt_navy;
        DEALLOCATE PREPARE stmt_navy;
 
        CREATE INDEX idx_pn_empno ON temp_period_navy(his_empno);
 
        -- ------------------------------------------------------------------
        -- STEP B: If using IPPIS, get IPPIS amounts for this period
        -- ------------------------------------------------------------------
        IF p_useippis = 'Y' THEN
 
            DROP TEMPORARY TABLE IF EXISTS temp_period_ippis;
            CREATE TEMPORARY TABLE temp_period_ippis AS
            SELECT
                ip.numb as his_empno,
                ip.type as his_type,
                LEFT(ip.bp, 30) as elmdesc,
                MAX(ip.bpm) as amt,
                -- Normalize bpc: treat PL same as PR (deduction)
                CASE WHEN ip.bpc = 'PL' THEN 'PR' ELSE ip.bpc END as bpc,
                -- Normalize bpa: PL often has empty bpa, default to DEDUCTIONS
                CASE
                    WHEN ip.bpc = 'PL' OR (ip.bpc = 'PR' AND IFNULL(ip.bpa, '') = '')
                    THEN 'DEDUCTIONS'
                    ELSE IFNULL(ip.bpa, '')
                END as bpa
            FROM py_ipis_payhistory ip
            WHERE ip.period = v_curperiod
              AND ip.numb IN (SELECT EMPL_ID FROM temp_employees)
            GROUP BY ip.numb, ip.type, LEFT(ip.bp, 30), ip.bpc, ip.bpa;
 
            CREATE INDEX idx_pi_empno ON temp_period_ippis(his_empno);
 
            -- Materialize IPPIS emp/type lists to avoid "Can't reopen table" error
            DROP TEMPORARY TABLE IF EXISTS temp_pi_emps;
            CREATE TEMPORARY TABLE temp_pi_emps AS
            SELECT DISTINCT his_empno FROM temp_period_ippis;
            CREATE INDEX idx_pie_empno ON temp_pi_emps(his_empno);
 
            DROP TEMPORARY TABLE IF EXISTS temp_pi_types;
            CREATE TEMPORARY TABLE temp_pi_types AS
            SELECT DISTINCT his_empno, his_type FROM temp_period_ippis;
            CREATE INDEX idx_pit_empno_type ON temp_pi_types(his_empno, his_type);
 
            -- Upsert IPPIS amounts into staging for this column
            SET @sql_upsert_ippis = CONCAT(
                'INSERT INTO temp_hist_staging (numb, his_type, description, bpc, bpa, source, amt', v_col, ') ',
                'SELECT ip.his_empno, ip.his_type, ip.elmdesc, ip.bpc, ip.bpa, ''IPPIS'', ip.amt ',
                'FROM temp_period_ippis ip ',
                'ON DUPLICATE KEY UPDATE ',
                '  amt', v_col, ' = VALUES(amt', v_col, '), ',
                '  source = CASE WHEN source = ''NAVY'' THEN ''BOTH'' ELSE source END'
            );
 
            PREPARE stmt_ui FROM @sql_upsert_ippis;
            EXECUTE stmt_ui;
            DEALLOCATE PREPARE stmt_ui;
 
            -- Upsert NAVY fallback using LEFT JOIN to avoid "Can't reopen table"
            SET @sql_upsert_navy_fb = CONCAT(
                'INSERT INTO temp_hist_staging (numb, his_type, description, bpc, bpa, source, amt', v_col, ') ',
                'SELECT pn.his_empno, pn.his_type, pn.elmdesc, pn.bpc, pn.bpa, ''NAVY'', pn.amt ',
                'FROM temp_period_navy pn ',
                'LEFT JOIN temp_pi_emps pie ON pie.his_empno = pn.his_empno ',
                'LEFT JOIN temp_pi_types pit ON pit.his_empno = pn.his_empno AND pit.his_type = pn.his_type ',
                'WHERE (pie.his_empno IS NULL OR pit.his_type IS NULL) ',
                'ON DUPLICATE KEY UPDATE ',
                '  amt', v_col, ' = VALUES(amt', v_col, ')'
            );
 
            PREPARE stmt_unf FROM @sql_upsert_navy_fb;
            EXECUTE stmt_unf;
            DEALLOCATE PREPARE stmt_unf;
 
            DROP TEMPORARY TABLE IF EXISTS temp_period_ippis;
            DROP TEMPORARY TABLE IF EXISTS temp_pi_emps;
            DROP TEMPORARY TABLE IF EXISTS temp_pi_types;
 
        ELSE
            -- NAVY only — upsert all NAVY amounts for this column
            SET @sql_upsert_navy = CONCAT(
                'INSERT INTO temp_hist_staging (numb, his_type, description, bpc, bpa, source, amt', v_col, ') ',
                'SELECT pn.his_empno, pn.his_type, pn.elmdesc, pn.bpc, pn.bpa, ''NAVY'', pn.amt ',
                'FROM temp_period_navy pn ',
                'ON DUPLICATE KEY UPDATE ',
                '  amt', v_col, ' = VALUES(amt', v_col, ')'
            );
 
            PREPARE stmt_un FROM @sql_upsert_navy;
            EXECUTE stmt_un;
            DEALLOCATE PREPARE stmt_un;
        END IF;
 
        DROP TEMPORARY TABLE IF EXISTS temp_period_navy;
 
        -- Advance to next month
        SET v_curmonth = v_curmonth + 1;
        IF v_curmonth > 12 THEN
            SET v_curmonth = 1;
            SET v_curyear = CAST(CAST(v_curyear AS UNSIGNED) + 1 AS CHAR);
        END IF;
 
        SET v_col = v_col + 1;
    END WHILE;
 
    -- -----------------------------------------------------------------------
    -- Build period labels (period1..period12) for header reference
    -- -----------------------------------------------------------------------
    SET v_col = 1;
    SET v_curyear  = v_fromyear;
    SET v_curmonth = v_frommonth;
 
    -- Compute all period labels into variables for the final insert
    SET @p1=''; SET @p2=''; SET @p3=''; SET @p4='';
    SET @p5=''; SET @p6=''; SET @p7=''; SET @p8='';
    SET @p9=''; SET @p10=''; SET @p11=''; SET @p12='';
 
    WHILE v_col <= v_numperiods DO
        SET @curp = CONCAT(v_curyear, LPAD(v_curmonth, 2, '0'));
        CASE v_col
            WHEN 1  THEN SET @p1  = @curp;
            WHEN 2  THEN SET @p2  = @curp;
            WHEN 3  THEN SET @p3  = @curp;
            WHEN 4  THEN SET @p4  = @curp;
            WHEN 5  THEN SET @p5  = @curp;
            WHEN 6  THEN SET @p6  = @curp;
            WHEN 7  THEN SET @p7  = @curp;
            WHEN 8  THEN SET @p8  = @curp;
            WHEN 9  THEN SET @p9  = @curp;
            WHEN 10 THEN SET @p10 = @curp;
            WHEN 11 THEN SET @p11 = @curp;
            WHEN 12 THEN SET @p12 = @curp;
            ELSE BEGIN END;
        END CASE;
 
        SET v_curmonth = v_curmonth + 1;
        IF v_curmonth > 12 THEN
            SET v_curmonth = 1;
            SET v_curyear = CAST(CAST(v_curyear AS UNSIGNED) + 1 AS CHAR);
        END IF;
        SET v_col = v_col + 1;
    END WHILE;
 
    -- -----------------------------------------------------------------------
    -- Final insert from staging → py_websalaryhistory
    -- Join with employee info for name/payclass
    -- -----------------------------------------------------------------------
    INSERT INTO py_websalaryhistory (
        work_station, numb, surname, othername, payclass,
        his_type, description, bpc, bpa, source,
        fromperiod, toperiod,
        period1,  amt1,  period2,  amt2,  period3,  amt3,
        period4,  amt4,  period5,  amt5,  period6,  amt6,
        period7,  amt7,  period8,  amt8,  period9,  amt9,
        period10, amt10, period11, amt11, period12, amt12
    )
    SELECT
        p_username,
        s.numb,
        e.Surname,
        e.othername,
        p_payrollclass,
        s.his_type,
        s.description,
        s.bpc,
        s.bpa,
        s.source,
        p_fromperiod,
        p_toperiod,
        @p1,  s.amt1,  @p2,  s.amt2,  @p3,  s.amt3,
        @p4,  s.amt4,  @p5,  s.amt5,  @p6,  s.amt6,
        @p7,  s.amt7,  @p8,  s.amt8,  @p9,  s.amt9,
        @p10, s.amt10, @p11, s.amt11, @p12, s.amt12
    FROM temp_hist_staging s
    INNER JOIN temp_employees e ON e.EMPL_ID = s.numb
    ORDER BY s.numb, s.bpc, s.his_type;
 
    -- Cleanup
    DROP TEMPORARY TABLE IF EXISTS temp_employees;
    DROP TEMPORARY TABLE IF EXISTS temp_hist_staging;
    DROP TEMPORARY TABLE IF EXISTS temp_period_navy;
    DROP TEMPORARY TABLE IF EXISTS temp_period_ippis;
    DROP TEMPORARY TABLE IF EXISTS temp_pi_emps;
    DROP TEMPORARY TABLE IF EXISTS temp_pi_types;
 
    -- Return summary
    SELECT
        COUNT(DISTINCT numb)  as total_employees,
        COUNT(*)              as total_records,
        v_numperiods          as periods_processed,
        p_fromperiod          as from_period,
        p_toperiod            as to_period
    FROM py_websalaryhistory
    WHERE work_station = p_username
      AND fromperiod   = p_fromperiod
      AND toperiod     = p_toperiod;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_get_value` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_get_value`(
    IN wempno VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN wtype  VARCHAR(6)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    OUT wresult DECIMAL(19,4),
    OUT retcode TINYINT
)
proc_body: BEGIN                        -- ← label added here
    DECLARE v_perc        VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    DECLARE v_dependence  VARCHAR(6)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    DECLARE v_std         DECIMAL(19,4);
    DECLARE v_maxi        DECIMAL(19,4);
    DECLARE v_dateleft    VARCHAR(8)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    DECLARE v_gradelevel  VARCHAR(4)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    DECLARE v_payindic    VARCHAR(1)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    DECLARE v_nmth        INT;
    DECLARE v_payable     DECIMAL(19,4);
    DECLARE v_thismth     DECIMAL(19,4);

    SET wresult = 0;
    SET retcode = 0;

    -- ── 1. Load element config once ──────────────────────────────────────
    SELECT COALESCE(NULLIF(TRIM(perc),''), '0'),
           COALESCE(dependence, ''),
           COALESCE(std,  0),
           COALESCE(maxi, 0)
    INTO   v_perc, v_dependence, v_std, v_maxi
    FROM   py_elementType
    WHERE  paymenttype = wtype
    LIMIT  1;

    IF v_perc IS NULL THEN
        LEAVE proc_body;                -- ← now matches the label above
    END IF;

    -- ── 2. Branch on perc ────────────────────────────────────────────────
    CASE v_perc

        WHEN 'S' THEN
            SET wresult = v_std;

        WHEN 'R' THEN
            SELECT COALESCE(dateleft,''), gradelevel
            INTO   v_dateleft, v_gradelevel
            FROM   py_wkemployees
            WHERE  empl_id = wempno
            LIMIT  1;

            IF COALESCE(v_dateleft,'') = '' AND v_gradelevel < '2101' THEN
                SELECT CASE LEFT(v_gradelevel,2)
                           WHEN '01' THEN COALESCE(one_amount01,0)
                           WHEN '02' THEN COALESCE(one_amount02,0)
                           WHEN '03' THEN COALESCE(one_amount03,0)
                           WHEN '04' THEN COALESCE(one_amount04,0)
                           WHEN '05' THEN COALESCE(one_amount05,0)
                           WHEN '06' THEN COALESCE(one_amount06,0)
                           WHEN '07' THEN COALESCE(one_amount07,0)
                           WHEN '08' THEN COALESCE(one_amount08,0)
                           WHEN '09' THEN COALESCE(one_amount09,0)
                           WHEN '10' THEN COALESCE(one_amount10,0)
                           WHEN '11' THEN COALESCE(one_amount11,0)
                           WHEN '12' THEN COALESCE(one_amount12,0)
                           WHEN '13' THEN COALESCE(one_amount13,0)
                           WHEN '14' THEN COALESCE(one_amount14,0)
                           WHEN '15' THEN COALESCE(one_amount15,0)
                           WHEN '16' THEN COALESCE(one_amount16,0)
                           WHEN '17' THEN COALESCE(one_amount17,0)
                           WHEN '18' THEN COALESCE(one_amount18,0)
                           WHEN '19' THEN COALESCE(one_amount19,0)
                           WHEN '20' THEN COALESCE(one_amount20,0)
                           WHEN '21' THEN COALESCE(one_amount21,0)
                           WHEN '22' THEN COALESCE(one_amount22,0)
                           ELSE 0
                       END
                INTO   wresult
                FROM   py_payperrank
                WHERE  one_type = wtype
                LIMIT  1;
            END IF;

        WHEN 'P' THEN
            SELECT payindic, COALESCE(nmth,0),
                   COALESCE(totamtpayable,0), COALESCE(amtthismth,0)
            INTO   v_payindic, v_nmth, v_payable, v_thismth
            FROM   py_masterpayded
            WHERE  his_type  = v_dependence
              AND  his_empno = wempno
            LIMIT  1;

            IF v_payindic IS NOT NULL THEN
                IF v_payindic IN ('T','L') THEN
                    SET wresult = CASE WHEN v_nmth <> 0
                                       THEN (v_payable / v_nmth) * (v_std / 100)
                                       ELSE  v_thismth * v_std / 100
                                  END;
                ELSE
                    SET wresult = CASE WHEN v_thismth = 0
                                       THEN (v_payable / 12) * (v_std / 100)
                                       ELSE  v_thismth * v_std / 100
                                  END;
                END IF;
                IF v_maxi > 0 AND wresult > v_maxi THEN
                    SET wresult = v_maxi;
                END IF;
            END IF;

        WHEN 'D' THEN
            SELECT payindic, COALESCE(nmth,0),
                   COALESCE(totamtpayable,0), COALESCE(amtthismth,0)
            INTO   v_payindic, v_nmth, v_payable, v_thismth
            FROM   py_masterpayded
            WHERE  his_type  = v_dependence
              AND  his_empno = wempno
            LIMIT  1;

            IF v_payindic IS NOT NULL AND v_std <> 0 THEN
                IF v_payindic IN ('T','L') THEN
                    SET wresult = CASE WHEN v_nmth <> 0
                                       THEN (v_payable / v_nmth) / v_std
                                       ELSE  v_thismth / v_std
                                  END;
                ELSE
                    SET wresult = CASE WHEN v_thismth = 0
                                       THEN (v_payable / 12) / v_std
                                       ELSE  v_thismth / v_std
                                  END;
                END IF;
                IF v_maxi > 0 AND wresult > v_maxi THEN
                    SET wresult = v_maxi;
                END IF;
            END IF;

        ELSE
            SET wresult = 0;

    END CASE;

END proc_body ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_py37Monthend` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_py37Monthend`(
    IN p_thismonth TINYINT,
    IN p_thisyear SMALLINT,
    IN p_id_user VARCHAR(20)
)
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_count_payded INT DEFAULT 0;
    DECLARE v_count_cum INT DEFAULT 0;
    DECLARE v_sql_init TEXT;
    DECLARE v_sql_payded TEXT;
    DECLARE v_sql_cum TEXT;
    
    -- Exception handler for rollback
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        
        -- Log error if performance table exists
        INSERT IGNORE INTO py_performance_log (
            procedure_name, process_year, process_month, status, 
            started_at, completed_at, error_details
        ) VALUES (
            'py_py37Monthend', p_thisyear, p_thismonth, 'FAILED', 
            v_start, NOW(),
            CONCAT('Month-end failed by ', COALESCE(p_id_user,''))
        );
        
        RESIGNAL;
    END;

    START TRANSACTION;

    -- =============================================
    -- STEP 1: INITIALIZE CURRENT MONTH IN py_payhistory
    -- =============================================
    SET @sql = CONCAT('
        UPDATE py_payhistory 
        SET amtthismth', p_thismonth, ' = 0, 
            bankacnumber', p_thismonth, ' = '''', 
            bankbranch', p_thismonth, ' = '''', 
            bankcode', p_thismonth, ' = '''', 
            loan', p_thismonth, ' = 0, 
            nmth', p_thismonth, ' = 0, 
            payindic', p_thismonth, ' = '''', 
            Initialloan', p_thismonth, ' = 0, 
            totpaidtodate', p_thismonth, ' = 0, 
            totamtpayable', p_thismonth, ' = 0
        WHERE his_year = ', p_thisyear
    );
    
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;

    -- =============================================
    -- STEP 2: TRANSFER DATA FROM py_masterpayded
    -- =============================================
    SET @sql = CONCAT('
        INSERT INTO py_payhistory (
            his_empno, his_year, his_type, createdby, datecreated,
            amtthismth', p_thismonth, ', 
            totamtpayable', p_thismonth, ', 
            totpaidtodate', p_thismonth, ', 
            Initialloan', p_thismonth, ', 
            payindic', p_thismonth, ', 
            nmth', p_thismonth, '
        )
        SELECT 
            his_empno, ', p_thisyear, ', his_type, createdby, datecreated,
            IFNULL(amtthismth, 0), 
            IFNULL(totamtpayable, 0), 
            IFNULL(totpaidtodate, 0),
            IFNULL(Initialloan, 0), 
            IFNULL(payindic, ''''), 
            IFNULL(nmth, 0)
        FROM py_masterpayded
        WHERE IFNULL(amtthismth, 0) > 0 
          AND LEFT(IFNULL(his_type,''''), 2) <> ''FP''
        ON DUPLICATE KEY UPDATE
            amtthismth', p_thismonth, ' = VALUES(amtthismth', p_thismonth, '),
            totamtpayable', p_thismonth, ' = VALUES(totamtpayable', p_thismonth, '),
            totpaidtodate', p_thismonth, ' = VALUES(totpaidtodate', p_thismonth, '),
            Initialloan', p_thismonth, ' = VALUES(Initialloan', p_thismonth, '),
            payindic', p_thismonth, ' = VALUES(payindic', p_thismonth, '),
            nmth', p_thismonth, ' = VALUES(nmth', p_thismonth, '),
            createdby = VALUES(createdby)
    ');
    
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    SET v_count_payded = ROW_COUNT();
    DEALLOCATE PREPARE stmt;

    -- =============================================
    -- STEP 3: TRANSFER DATA FROM py_mastercum (Net Pay as PY01)
    -- =============================================
    SET @sql = CONCAT('
        INSERT INTO py_payhistory (
            his_empno, his_year, his_type, createdby, datecreated,
            amtthismth', p_thismonth, ', 
            totpaidtodate', p_thismonth, ', 
            bankcode', p_thismonth, ', 
            bankbranch', p_thismonth, ', 
            bankacnumber', p_thismonth, '
        )
        SELECT 
            mc.his_empno, ', p_thisyear, ', ''PY01'', 
            mc.createdby, 
            mc.datecreated,
            IFNULL(mc.his_netmth, 0), 
            IFNULL(mc.his_nettodate, 0),
            COALESCE(e.bankcode, ''''), 
            COALESCE(e.bankbranch, ''''), 
            COALESCE(e.bankacnumber, '''')
        FROM py_mastercum mc
        LEFT JOIN hicaddata.hr_employees e ON e.empl_id = mc.his_empno
        WHERE mc.his_type = ', p_thismonth, '
        ON DUPLICATE KEY UPDATE
            amtthismth', p_thismonth, ' = VALUES(amtthismth', p_thismonth, '),
            totpaidtodate', p_thismonth, ' = VALUES(totpaidtodate', p_thismonth, '),
            bankcode', p_thismonth, ' = VALUES(bankcode', p_thismonth, '),
            bankbranch', p_thismonth, ' = VALUES(bankbranch', p_thismonth, '),
            bankacnumber', p_thismonth, ' = VALUES(bankacnumber', p_thismonth, '),
            createdby = VALUES(createdby)
    ');
    
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    SET v_count_cum = ROW_COUNT();
    DEALLOCATE PREPARE stmt;

    -- =============================================
    -- STEP 4: CLEAR WORKING TABLES (No archiving - handled elsewhere)
    -- =============================================
    TRUNCATE TABLE py_payded;
    TRUNCATE TABLE py_cumulated;

    COMMIT;

    -- =============================================
    -- STEP 5: LOG PERFORMANCE (if table exists)
    -- =============================================
    INSERT IGNORE INTO py_performance_log (
        procedure_name, process_year, process_month, 
        records_processed, execution_time_ms, 
        started_at, completed_at, status
    ) VALUES (
        'py_py37Monthend', p_thisyear, p_thismonth,
        v_count_payded + v_count_cum,
        TIMESTAMPDIFF(MICROSECOND, v_start, NOW()) / 1000,
        v_start, NOW(), 'SUCCESS'
    );

    -- Return success information
    SELECT 
        'SUCCESS' AS status,
        p_thisyear AS process_year,
        p_thismonth AS process_month,
        v_count_payded AS payded_rows_processed,
        v_count_cum AS mastercum_rows_processed,
        v_count_payded + v_count_cum AS total_rows,
        CONCAT(TIMESTAMPDIFF(SECOND, v_start, NOW()), 's') AS execution_time;
        
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_recall_payrollfiles_optimized` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_recall_payrollfiles_optimized`(
    IN p_year INT,
    IN p_month TINYINT,
    IN p_user VARCHAR(100)
)
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_count INT DEFAULT 0;

    -- ===============================
    -- ERROR HANDLER
    -- ===============================
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        UPDATE py_process_control
        SET status = 'FAILED',
            error_message = CONCAT('Recall failed by ', COALESCE(p_user,''))
        WHERE process_year = p_year AND process_month = p_month;

        INSERT INTO py_performance_log (
            procedure_name, process_year, process_month, status,
            started_at, completed_at, error_details
        )
        VALUES (
            'py_recall_payrollfiles_optimized',
            p_year, p_month, 'FAILED',
            v_start, NOW(),
            CONCAT('Exception by ', COALESCE(p_user,''))
        );
        RESIGNAL;
    END;

    -- ====================================
    -- TEMPORARY PERFORMANCE BOOST
    -- ====================================
    SET FOREIGN_KEY_CHECKS = 0;
    SET UNIQUE_CHECKS = 0;
    SET AUTOCOMMIT = 0;
    SET SQL_LOG_BIN = 0;

    START TRANSACTION;

    -- Validate that snapshot tables exist
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_name = 'py_savpayded'
          AND table_schema = DATABASE()
    ) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Recall failed: no saved payroll snapshot (py_savpayded missing)';
    END IF;

    -- ====================================
    -- RESTORE PAYDED
    -- ====================================
    TRUNCATE TABLE py_payded;
    INSERT INTO py_payded SELECT * FROM py_savpayded;
    SET v_count = ROW_COUNT();

    -- ====================================
    -- RESTORE ALL MASTER & TRANSACTION SNAPSHOTS
    -- ====================================
    TRUNCATE TABLE py_masterpayded;
    INSERT INTO py_masterpayded SELECT * FROM py_savmaspayded;

    TRUNCATE TABLE py_mastercum;
    INSERT INTO py_mastercum SELECT * FROM py_savmascum;

    TRUNCATE TABLE py_masterover;
    INSERT INTO py_masterover SELECT * FROM py_savmasterover;

    TRUNCATE TABLE py_masterope;
    INSERT INTO py_masterope SELECT * FROM py_savmasterope;

    TRUNCATE TABLE py_cumulated;
    INSERT INTO py_cumulated SELECT * FROM py_savcumulated;

    TRUNCATE TABLE py_overtime;
    INSERT INTO py_overtime SELECT * FROM py_savovertime;

    TRUNCATE TABLE py_operative;
    INSERT INTO py_operative SELECT * FROM py_savoperative;

    TRUNCATE TABLE py_header;
    INSERT INTO py_header SELECT * FROM py_savheader;

    TRUNCATE TABLE py_stdrate;
    INSERT INTO py_stdrate SELECT * FROM py_savstdrate;

    TRUNCATE TABLE py_elementType;
    INSERT INTO py_elementType SELECT * FROM py_savelement;

    -- ====================================
    -- RESET PROCESS CONTROL
    -- ====================================
    INSERT INTO py_process_control (
        process_year, process_month, status, phase, started_by, started_date
    )
    VALUES (p_year, p_month, 'PENDING', 'DATA_ENTRY_OPEN', p_user, NOW())
    ON DUPLICATE KEY UPDATE
        status = 'PENDING',
        phase = 'DATA_ENTRY_OPEN',
        started_by = p_user,
        started_date = NOW();

    UPDATE py_stdrate
    SET sun = 0, createdby = p_user
    WHERE type = 'BT05';

    -- ====================================
    -- PERFORMANCE LOG
    -- ====================================
    INSERT INTO py_performance_log (
        procedure_name, process_year, process_month, records_processed,
        execution_time_ms, started_at, completed_at, status
    )
    VALUES (
        'py_recall_payrollfiles_optimized',
        p_year, p_month,
        v_count,
        TIMESTAMPDIFF(MICROSECOND, v_start, NOW()) / 1000,
        v_start, NOW(),
        'SUCCESS'
    );

    COMMIT;

    -- Re-enable system flags
    SET FOREIGN_KEY_CHECKS = 1;
    SET UNIQUE_CHECKS = 1;
    SET AUTOCOMMIT = 1;
    SET SQL_LOG_BIN = 1;

    SELECT 'SUCCESS' AS status, v_count AS records_restored;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_save_payrollfiles_optimized` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_save_payrollfiles_optimized`(
    IN p_year INT,
    IN p_month TINYINT,
    IN p_user VARCHAR(100)
)
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_total INT DEFAULT 0;

    -- =====================================================
    -- ERROR HANDLER
    -- =====================================================
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        INSERT INTO py_performance_log (
            procedure_name, process_year, process_month, status, started_at, completed_at, error_details
        )
        VALUES (
            'py_save_payrollfiles_optimized', p_year, p_month, 'FAILED', v_start, NOW(), CONCAT('Failed by ', p_user)
        );
        RESIGNAL;
    END;

    START TRANSACTION;

    -- Temporarily disable constraints for bulk speed
    SET foreign_key_checks = 0;
    SET unique_checks = 0;

    -- =====================================================
    -- 1️⃣ Snapshot working input tables
    -- =====================================================
	CREATE TABLE IF NOT EXISTS py_savpayded LIKE py_payded;
    ALTER TABLE py_savpayded DISABLE KEYS;
    TRUNCATE TABLE py_savpayded;
    INSERT INTO py_savpayded SELECT * FROM py_payded;
    ALTER TABLE py_savpayded ENABLE KEYS;

    CREATE TABLE IF NOT EXISTS py_savcumulated LIKE py_cumulated;
    ALTER TABLE py_savcumulated DISABLE KEYS;
    TRUNCATE TABLE py_savcumulated;
    INSERT INTO py_savcumulated SELECT * FROM py_cumulated;
    ALTER TABLE py_savcumulated ENABLE KEYS;
    
	CREATE TABLE IF NOT EXISTS py_savovertime LIKE py_overtime;
    ALTER TABLE py_savovertime DISABLE KEYS;
    TRUNCATE TABLE py_savovertime;
    INSERT INTO py_savovertime SELECT * FROM py_overtime;
    ALTER TABLE py_savovertime ENABLE KEYS;

    CREATE TABLE IF NOT EXISTS py_savoperative LIKE py_operative;
	ALTER TABLE py_savoperative DISABLE KEYS;
    TRUNCATE TABLE py_savoperative;
    INSERT INTO py_savoperative SELECT * FROM py_operative;
    ALTER TABLE py_savoperative DISABLE KEYS;

    CREATE TABLE IF NOT EXISTS py_savheader LIKE py_header;
    ALTER TABLE py_savheader DISABLE KEYS;
    TRUNCATE TABLE py_savheader;
    INSERT INTO py_savheader SELECT * FROM py_header;
    ALTER TABLE py_savheader DISABLE KEYS;

    -- =====================================================
    -- 2️⃣ Snapshot master tables
    -- =====================================================
    CREATE TABLE IF NOT EXISTS py_savstdrate LIKE py_stdrate;
    ALTER TABLE py_savstdrate DISABLE KEYS;
    TRUNCATE TABLE py_savstdrate;
    INSERT INTO py_savstdrate SELECT * FROM py_stdrate;
    ALTER TABLE py_savstdrate ENABLE KEYS;

    CREATE TABLE IF NOT EXISTS py_savmaspayded LIKE py_masterpayded;
    ALTER TABLE py_savmaspayded DISABLE KEYS;
    TRUNCATE TABLE py_savmaspayded;
    INSERT INTO py_savmaspayded SELECT * FROM py_masterpayded;
    ALTER TABLE py_savmaspayded ENABLE KEYS;

    CREATE TABLE IF NOT EXISTS py_savmascum LIKE py_mastercum;
    ALTER TABLE py_savmascum DISABLE KEYS;
    TRUNCATE TABLE py_savmascum;
    INSERT INTO py_savmascum SELECT * FROM py_mastercum;
    ALTER TABLE py_savmascum ENABLE KEYS;

    CREATE TABLE IF NOT EXISTS py_savmasterover LIKE py_masterover;
    ALTER TABLE py_savmasterover DISABLE KEYS;
    TRUNCATE TABLE py_savmasterover;
    INSERT INTO py_savmasterover SELECT * FROM py_masterover;
    ALTER TABLE py_savmasterover ENABLE KEYS;

    CREATE TABLE IF NOT EXISTS py_savmasterope LIKE py_masterope;
    ALTER TABLE py_savmasterope DISABLE KEYS;
    TRUNCATE TABLE py_savmasterope;
    INSERT INTO py_savmasterope SELECT * FROM py_masterope;
    ALTER TABLE py_savmasterope ENABLE KEYS;

    CREATE TABLE IF NOT EXISTS py_savelement LIKE py_elementtype;
    ALTER TABLE py_savelement DISABLE KEYS;
    TRUNCATE TABLE py_savelement;
    INSERT INTO py_savelement SELECT * FROM py_elementtype;
    ALTER TABLE py_savelement ENABLE KEYS;

    -- =====================================================
    -- 3️⃣ Update process control
    -- =====================================================
    INSERT INTO py_process_control (process_year, process_month, status, phase, started_by, started_date)
    VALUES (p_year, p_month, 'BACKED_UP', 'DATA_SAVED', p_user, NOW())
    ON DUPLICATE KEY UPDATE
        status = 'BACKED_UP',
        phase = 'DATA_SAVED',
        started_by = p_user,
        started_date = NOW();

    -- =====================================================
    -- 4️⃣ Log performance
    -- =====================================================
    SET v_total = (
        (SELECT COUNT(*) FROM py_savpayded) +
        (SELECT COUNT(*) FROM py_savmaspayded)
    );

    INSERT INTO py_performance_log (
        procedure_name, process_year, process_month, records_processed, execution_time_ms, started_at, completed_at, status
    ) VALUES (
        'py_save_payrollfiles_optimized',
        p_year, p_month,
        v_total,
        TIMESTAMPDIFF(MICROSECOND, v_start, NOW()) / 1000,
        v_start, NOW(),
        'SUCCESS'
    );

    -- Re-enable constraints after inserts
    SET foreign_key_checks = 1;
    SET unique_checks = 1;

    COMMIT;

    SELECT 'SUCCESS' AS status, v_total AS total_records_saved;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_updatepayroll_00_optimized` */;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci ;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_updatepayroll_00_optimized`()
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_total_count INT DEFAULT 0;
    DECLARE v_batch_size INT DEFAULT 1000;
    DECLARE v_offset INT DEFAULT 0;
    DECLARE v_emp_count INT DEFAULT 0;
    DECLARE v_batch_count INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        INSERT INTO py_performance_log (procedure_name, status, started_at, completed_at, error_details)
        VALUES ('py_updatepayroll_00_optimized','FAILED', v_start, NOW(), 'Create compulsory records failed');
        RESIGNAL;
    END;

    -- Get total employee count
    SELECT COUNT(*) INTO v_emp_count FROM py_wkemployees;

    -- Get element types once (cache in session variable)
    DROP TEMPORARY TABLE IF EXISTS tmp_bpay_elements;
    CREATE TEMPORARY TABLE tmp_bpay_elements (
        paymenttype VARCHAR(7) COLLATE utf8mb4_unicode_ci
    ) ENGINE=MEMORY COLLATE=utf8mb4_unicode_ci;
    
    INSERT INTO tmp_bpay_elements (paymenttype)
    SELECT paymenttype 
    FROM py_elementtype 
    WHERE bpay = 'Yes' 
    AND IFNULL(status,'Active') <> 'Inactive';

    START TRANSACTION;

    -- Process in batches to avoid memory issues
    WHILE v_offset < v_emp_count DO
        INSERT INTO py_masterpayded (
            his_empno, his_type, amtthismth, totamtpayable, totpaidtodate, 
            his_balance, initialloan, hisvar, payindic, nmth, 
            month1, month2, month3, month4, month5, month6, 
            month7, month8, month9, month10, month11, month12,
            createdby, datecreated
        )
        SELECT 
            we.empl_id COLLATE utf8mb4_unicode_ci,
            et.paymenttype COLLATE utf8mb4_unicode_ci,
            0,
            0.01,
            0,
            0,
            0,
            0,
            '',
            0,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
            'SYSTEM S/W',
            NOW()
        FROM (
            SELECT empl_id 
            FROM py_wkemployees 
            ORDER BY empl_id
            LIMIT v_batch_size OFFSET v_offset
        ) we
        CROSS JOIN tmp_bpay_elements et
        WHERE NOT EXISTS (
            SELECT 1 FROM py_masterpayded mp 
            WHERE mp.his_empno COLLATE utf8mb4_unicode_ci = we.empl_id COLLATE utf8mb4_unicode_ci
            AND mp.his_type COLLATE utf8mb4_unicode_ci = et.paymenttype COLLATE utf8mb4_unicode_ci
        );

        SET v_batch_count = ROW_COUNT();
        SET v_total_count = v_total_count + v_batch_count;
        SET v_offset = v_offset + v_batch_size;
        
        -- Commit every batch to avoid long locks
        COMMIT;
        START TRANSACTION;
    END WHILE;

    DROP TEMPORARY TABLE IF EXISTS tmp_bpay_elements;

    INSERT INTO py_performance_log (procedure_name, records_processed, execution_time_ms, started_at, completed_at, status)
    VALUES ('py_updatepayroll_00_optimized', v_total_count, TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, v_start, NOW(), 'SUCCESS');

    COMMIT;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ;
/*!50003 DROP PROCEDURE IF EXISTS `py_updatepayroll_01_optimized` */;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci ;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_updatepayroll_01_optimized`(
    IN p_year INT,
    IN p_month TINYINT
)
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_count INT DEFAULT 0;
    DECLARE v_basictype VARCHAR(20) DEFAULT NULL;
    DECLARE v_stdfix VARCHAR(1) DEFAULT 'N';
    DECLARE v_relay DECIMAL(15,6) DEFAULT 0;
    DECLARE v_shift DECIMAL(15,6) DEFAULT 0;
    
    -- Overtime rates
    DECLARE v_ord_rate DECIMAL(15,6) DEFAULT 0;
    DECLARE v_sat_rate DECIMAL(15,6) DEFAULT 0;
    DECLARE v_sun_rate DECIMAL(15,6) DEFAULT 0;
    DECLARE v_pub_rate DECIMAL(15,6) DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        INSERT INTO py_performance_log (procedure_name, process_year, process_month, status, started_at, completed_at, error_details)
        VALUES ('py_updatepayroll_01_optimized', p_year, p_month, 'FAILED', v_start, NOW(), 'Hourly/Overtime update failed');
        RESIGNAL;
    END;

    START TRANSACTION;

    -- Get basic payment type from BT04
    SELECT basicpay INTO v_basictype
    FROM py_stdrate
    WHERE type = 'BT04'
    LIMIT 1;

    -- Get BT02 rates for normal hours (stdfix, relay, shift)
    SELECT IFNULL(stdfix,'N'), IFNULL(relay,0), IFNULL(shift,0)
    INTO v_stdfix, v_relay, v_shift
    FROM py_stdrate
    WHERE type = 'BT02'
    LIMIT 1;

    -- Get BT03 overtime rates
    SELECT IFNULL(ord,0), IFNULL(sat,0), IFNULL(sun,0), IFNULL(pub,0)
    INTO v_ord_rate, v_sat_rate, v_sun_rate, v_pub_rate
    FROM py_stdrate
    WHERE type = 'BT03'
    LIMIT 1;

    -- Build basic rate lookup table
    DROP TEMPORARY TABLE IF EXISTS tmp_basic_rate;
    CREATE TEMPORARY TABLE tmp_basic_rate (
        empl_id VARCHAR(50) COLLATE utf8mb4_unicode_ci PRIMARY KEY,
        basic_rate DECIMAL(15,6)
    ) ENGINE=MEMORY COLLATE=utf8mb4_unicode_ci;

    INSERT INTO tmp_basic_rate (empl_id, basic_rate)
    SELECT his_empno COLLATE utf8mb4_unicode_ci, (totamtpayable / 2112)
    FROM py_masterpayded
    WHERE his_type COLLATE utf8mb4_unicode_ci = v_basictype AND totamtpayable > 0;

    -- Update/Insert py_masterope from py_operative
    INSERT INTO py_masterope (
        his_empno, his_type, his_htodate, his_hdone1, his_hdone2, 
        his_sdone1, his_sdone2, his_rdone1, his_rdone2,
        createdby, datecreated
    )
    SELECT 
        empl_id COLLATE utf8mb4_unicode_ci, 
        type COLLATE utf8mb4_unicode_ci,
        IFNULL(htodate,0) + 176,
        IFNULL(hdone1,0),
        IFNULL(hdone1,0) + IFNULL(hdone2,0),
        IFNULL(sdone1,0),
        IFNULL(sdone1,0) + IFNULL(sdone2,0),
        IFNULL(rdone1,0),
        IFNULL(rdone1,0) + IFNULL(rdone2,0),
        createdby COLLATE utf8mb4_unicode_ci,
        datecreated
    FROM py_operative
    ON DUPLICATE KEY UPDATE
        his_htodate = VALUES(his_htodate),
        his_hdone1 = VALUES(his_hdone1),
        his_hdone2 = VALUES(his_hdone2),
        his_sdone1 = VALUES(his_sdone1),
        his_sdone2 = VALUES(his_sdone2),
        his_rdone1 = VALUES(his_rdone1),
        his_rdone2 = VALUES(his_rdone2),
        createdby = VALUES(createdby),
        datecreated = VALUES(datecreated);

    -- Update masterpayded for operative types (shift/relay)
    INSERT INTO py_masterpayded (
        his_empno, his_type, amtthismth, totamtpayable, totpaidtodate,
        his_balance, initialloan, hisvar, payindic, nmth,
        month1, month2, month3, month4, month5, month6,
        month7, month8, month9, month10, month11, month12,
        createdby, datecreated
    )
    SELECT 
        op.empl_id COLLATE utf8mb4_unicode_ci,
        op.type COLLATE utf8mb4_unicode_ci,
        ROUND(
            CASE WHEN v_stdfix = 'F' 
            THEN (IFNULL(op.sdone1,0) * v_shift + IFNULL(op.rdone1,0) * v_relay)
            ELSE (IFNULL(op.sdone1,0) * v_shift * IFNULL(br.basic_rate,0) + 
                  IFNULL(op.rdone1,0) * v_relay * IFNULL(br.basic_rate,0))
            END, 2
        ),
        1, 0, 0, 0, 0, '', 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        op.createdby COLLATE utf8mb4_unicode_ci, op.datecreated
    FROM py_operative op
    LEFT JOIN tmp_basic_rate br ON br.empl_id COLLATE utf8mb4_unicode_ci = op.empl_id COLLATE utf8mb4_unicode_ci
    ON DUPLICATE KEY UPDATE
        amtthismth = VALUES(amtthismth),
        createdby = VALUES(createdby),
        datecreated = VALUES(datecreated);

    -- Update BT01 (normal hours hdone1)
    INSERT INTO py_masterpayded (
        his_empno, his_type, amtthismth, totamtpayable, totpaidtodate,
        his_balance, initialloan, hisvar, payindic, nmth,
        month1, month2, month3, month4, month5, month6,
        month7, month8, month9, month10, month11, month12,
        createdby, datecreated
    )
    SELECT 
        op.empl_id COLLATE utf8mb4_unicode_ci,
        'BT01' COLLATE utf8mb4_unicode_ci,
        ROUND(IFNULL(op.hdone1,0) * IFNULL(br.basic_rate,0), 2),
        1, 0, 0, 0, 0, '', 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        op.createdby COLLATE utf8mb4_unicode_ci, op.datecreated
    FROM py_operative op
    LEFT JOIN tmp_basic_rate br ON br.empl_id COLLATE utf8mb4_unicode_ci = op.empl_id COLLATE utf8mb4_unicode_ci
    ON DUPLICATE KEY UPDATE
        amtthismth = VALUES(amtthismth),
        createdby = VALUES(createdby),
        datecreated = VALUES(datecreated);

    -- Process py_masterover from py_overtime
    INSERT INTO py_masterover (
        his_empno, his_type, his_ord, his_sat, his_sun, his_pub, his_todate,
        createdby
    )
    SELECT
        ot.empl_id COLLATE utf8mb4_unicode_ci,
        p_month,
        IFNULL(ot.ord,0),
        IFNULL(ot.sat,0),
        IFNULL(ot.sun,0),
        IFNULL(ot.pub,0),
        IFNULL(ot.todate,0) + IFNULL(ot.ord,0) + IFNULL(ot.sat,0) + IFNULL(ot.sun,0) + IFNULL(ot.pub,0),
        ot.createdby COLLATE utf8mb4_unicode_ci
    FROM py_overtime ot
    ON DUPLICATE KEY UPDATE
        his_ord = VALUES(his_ord),
        his_sat = VALUES(his_sat),
        his_sun = VALUES(his_sun),
        his_pub = VALUES(his_pub),
        his_todate = VALUES(his_todate),
        createdby = VALUES(createdby);

    -- Update masterpayded for overtime types
    INSERT INTO py_masterpayded (
        his_empno, his_type, amtthismth, totamtpayable, totpaidtodate,
        his_balance, initialloan, hisvar, payindic, nmth,
        month1, month2, month3, month4, month5, month6,
        month7, month8, month9, month10, month11, month12,
        createdby, datecreated
    )
    SELECT 
        ot.empl_id COLLATE utf8mb4_unicode_ci,
        ot.type COLLATE utf8mb4_unicode_ci,
        ROUND(
            CASE WHEN v_stdfix = 'F' 
            THEN (v_ord_rate * IFNULL(ot.ord,0) + v_sat_rate * IFNULL(ot.sat,0) + 
                  v_sun_rate * IFNULL(ot.sun,0) + v_pub_rate * IFNULL(ot.pub,0))
            ELSE ((v_ord_rate * IFNULL(ot.ord,0) + v_sat_rate * IFNULL(ot.sat,0) + 
                   v_sun_rate * IFNULL(ot.sun,0) + v_pub_rate * IFNULL(ot.pub,0)) * IFNULL(br.basic_rate,0))
            END, 2
        ),
        1, 0, 0, 0, 0, '', 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ot.createdby COLLATE utf8mb4_unicode_ci, ot.datecreated
    FROM py_overtime ot
    LEFT JOIN tmp_basic_rate br ON br.empl_id COLLATE utf8mb4_unicode_ci = ot.empl_id COLLATE utf8mb4_unicode_ci
    ON DUPLICATE KEY UPDATE
        amtthismth = VALUES(amtthismth),
        createdby = VALUES(createdby),
        datecreated = VALUES(datecreated);

    DROP TEMPORARY TABLE IF EXISTS tmp_basic_rate;

    SET v_count = (SELECT COUNT(*) FROM py_masterope) + (SELECT COUNT(*) FROM py_masterover);

    INSERT INTO py_performance_log (procedure_name, process_year, process_month, records_processed, execution_time_ms, started_at, completed_at, status)
    VALUES ('py_updatepayroll_01_optimized', p_year, p_month, v_count, TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, v_start, NOW(), 'SUCCESS');

    COMMIT;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ;
/*!50003 DROP PROCEDURE IF EXISTS `py_updatepayroll_02_optimized` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_updatepayroll_02_optimized`(
    IN p_year INT,
    IN p_month TINYINT
)
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_count INT DEFAULT 0;
    DECLARE v_kperiod VARCHAR(6);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        INSERT INTO py_performance_log (procedure_name, process_year, process_month, status, started_at, completed_at, error_details)
        VALUES ('py_updatepayroll_02_optimized', p_year, p_month, 'FAILED', v_start, NOW(), 'Standard payment/deduction failed');
        RESIGNAL;
    END;
    
    START TRANSACTION;
    
    -- Build period key
    SET v_kperiod = CONCAT(LPAD(p_year, 4, '0'), LPAD(p_month, 2, '0'));
    
    -- Insert/Update py_masterpayded from py_payded
    INSERT INTO py_masterpayded (
        his_empno, his_type, amtthismth, totamtpayable, totpaidtodate, 
        his_balance, initialloan, hisvar, payindic, nmth,
        month1, month2, month3, month4, month5, month6,
        month7, month8, month9, month10, month11, month12,
        createdby, datecreated
    )
    SELECT 
        pd.Empl_id COLLATE utf8mb4_unicode_ci,
        pd.type COLLATE utf8mb4_unicode_ci,
        0,
        CASE WHEN IFNULL(pd.mak1,'No') = 'Yes' THEN 0 ELSE IFNULL(pd.amtp,0) END,
        CASE WHEN IFNULL(pd.mak2,'No') = 'Yes' THEN 0 ELSE IFNULL(pd.amttd,0) END,
        0,
        CASE WHEN pd.payind = 'L' THEN IFNULL(pd.amtp,0) ELSE 0 END,
        CASE WHEN pd.amtad = 'Add' THEN IFNULL(pd.amt,0)
             WHEN pd.amtad = 'Deduct' THEN -IFNULL(pd.amt,0)
             ELSE 0 END,
        IFNULL(pd.payind COLLATE utf8mb4_unicode_ci,''),
        IFNULL(pd.nomth,0),
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        pd.createdby COLLATE utf8mb4_unicode_ci,
        pd.datecreated
    FROM py_payded pd
    ON DUPLICATE KEY UPDATE
        -- Always update these fields based on mak1/mak2 flags
        totamtpayable = CASE WHEN IFNULL(pd.mak1,'No') = 'Yes' THEN 0 ELSE IFNULL(pd.amtp,0) END,
        totpaidtodate = CASE WHEN IFNULL(pd.mak2,'No') = 'Yes' THEN 0 ELSE IFNULL(pd.amttd,0) END,
        initialloan = CASE WHEN pd.payind = 'L' THEN IFNULL(pd.amtp,0) ELSE initialloan END,
        hisvar = CASE WHEN pd.amtad = 'Add' THEN IFNULL(pd.amt,0)
                      WHEN pd.amtad = 'Deduct' THEN -IFNULL(pd.amt,0)
                      ELSE 0 END,
        payindic = IFNULL(pd.payind COLLATE utf8mb4_unicode_ci,''),
        nmth = IFNULL(pd.nomth,0),
        createdby = pd.createdby COLLATE utf8mb4_unicode_ci,
        datecreated = pd.datecreated;
    
    -- Insert/Update py_inputhistory
    INSERT INTO py_inputhistory (
        pay_period, empl_id, Type, amt, amtp, amttd, payind, nomth, mak1, mak2, createdby, DateCreated
    )
    SELECT 
        v_kperiod,
        pd.Empl_id COLLATE utf8mb4_unicode_ci,
        pd.type COLLATE utf8mb4_unicode_ci,
        0,
        IFNULL(pd.amtp,0),
        IFNULL(pd.amttd,0),
        IFNULL(pd.payind COLLATE utf8mb4_unicode_ci,''),
        IFNULL(pd.nomth,0),
        IFNULL(pd.mak1 COLLATE utf8mb4_unicode_ci,'No'),
        IFNULL(pd.mak2 COLLATE utf8mb4_unicode_ci,'No'),
        pd.createdby COLLATE utf8mb4_unicode_ci,
        pd.datecreated
    FROM py_payded pd
    ON DUPLICATE KEY UPDATE
        amt = VALUES(amt),
        amtp = VALUES(amtp),
        amttd = VALUES(amttd),
        payind = VALUES(payind),
        nomth = VALUES(nomth),
        mak1 = VALUES(mak1),
        mak2 = VALUES(mak2),
        createdby = VALUES(createdby),
        DateCreated = VALUES(DateCreated);
    
    SET v_count = ROW_COUNT();
    
    INSERT INTO py_performance_log (procedure_name, process_year, process_month, records_processed, execution_time_ms, started_at, completed_at, status)
    VALUES ('py_updatepayroll_02_optimized', p_year, p_month, v_count, TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, v_start, NOW(), 'SUCCESS');
    
    COMMIT;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_updatepayroll_03_optimized` */;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci ;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_updatepayroll_03_optimized`(
    IN p_month TINYINT
)
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_count INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        INSERT INTO py_performance_log (procedure_name, status, started_at, completed_at, error_details)
        VALUES ('py_updatepayroll_03_optimized', 'FAILED', v_start, NOW(), 'Cumulative transfer failed');
        RESIGNAL;
    END;

    START TRANSACTION;

    INSERT INTO py_mastercum (
        his_empno, his_type, his_taxabletodate, his_taxtodate, 
        his_grossmth, his_grosstodate, his_netmth, his_nettodate,
        his_taxfreepaytodate, his_taxmth, his_over, his_roundup, his_lastpay,
        createdby, datecreated
    )
    SELECT 
        empl_id COLLATE utf8mb4_unicode_ci,
        p_month,
        IFNULL(taxabletodate,0),
        IFNULL(taxtodate,0),
        IFNULL(grossmth,0),
        IFNULL(grosstodate,0),
        IFNULL(netmth,0),
        IFNULL(nettodate,0),
        0, 0, 0, 0, 0,
        createdby COLLATE utf8mb4_unicode_ci,
        datecreated
    FROM py_cumulated
    ON DUPLICATE KEY UPDATE
        his_taxabletodate = VALUES(his_taxabletodate),
        his_taxtodate = VALUES(his_taxtodate),
        his_grosstodate = VALUES(his_grosstodate),
        his_nettodate = VALUES(his_nettodate),
        createdby = VALUES(createdby),
        datecreated = VALUES(datecreated);

    SET v_count = ROW_COUNT();

    INSERT INTO py_performance_log (procedure_name, records_processed, execution_time_ms, started_at, completed_at, status)
    VALUES ('py_updatepayroll_03_optimized', v_count, TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, v_start, NOW(), 'SUCCESS');

    COMMIT;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ;
/*!50003 DROP PROCEDURE IF EXISTS `py_updatepayroll_04_optimized` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_updatepayroll_04_optimized`(
    IN p_year INT,
    IN p_month TINYINT
)
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_count INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        INSERT INTO py_performance_log (procedure_name, process_year, process_month, status, started_at, completed_at, error_details)
        VALUES ('py_updatepayroll_04_optimized', p_year, p_month, 'FAILED', v_start, NOW(), 'Dependent calc failed');
        RESIGNAL;
    END;

    START TRANSACTION;

    -- Update existing records based on dependence
    UPDATE py_masterpayded mp
    JOIN py_elementtype et ON mp.his_type COLLATE utf8mb4_unicode_ci = et.paymenttype COLLATE utf8mb4_unicode_ci
    LEFT JOIN py_masterpayded dep ON dep.his_empno COLLATE utf8mb4_unicode_ci = mp.his_empno COLLATE utf8mb4_unicode_ci 
                                  AND dep.his_type COLLATE utf8mb4_unicode_ci = et.dependence COLLATE utf8mb4_unicode_ci
    LEFT JOIN py_wkemployees we ON we.empl_id COLLATE utf8mb4_unicode_ci = mp.his_empno COLLATE utf8mb4_unicode_ci
    SET mp.amtthismth = ROUND(
        CASE et.perc COLLATE utf8mb4_unicode_ci
            WHEN 'P' THEN 
                LEAST(
                    IFNULL(et.maxi, 999999999),
                    CASE WHEN dep.payindic COLLATE utf8mb4_unicode_ci = 'T' AND dep.nmth != 0 
                         THEN ((IFNULL(dep.amtthismth,0) + IFNULL(dep.totamtpayable,0) / dep.nmth) * (et.std / 100))
                         WHEN dep.payindic COLLATE utf8mb4_unicode_ci = 'T' AND dep.nmth = 0
                         THEN (IFNULL(dep.amtthismth,0) * (et.std / 100))
                         ELSE ((IFNULL(dep.amtthismth,0) + IFNULL(dep.totamtpayable,0) / 12) * (et.std / 100))
                    END
                )
            WHEN 'D' THEN 
                CASE WHEN et.std != 0 THEN
                    LEAST(
                        IFNULL(et.maxi, 999999999),
                        CASE WHEN dep.payindic COLLATE utf8mb4_unicode_ci = 'T' AND dep.nmth != 0 
                             THEN ((IFNULL(dep.amtthismth,0) + IFNULL(dep.totamtpayable,0) / dep.nmth) / et.std)
                             WHEN dep.payindic COLLATE utf8mb4_unicode_ci = 'T' AND dep.nmth = 0
                             THEN (IFNULL(dep.amtthismth,0) / et.std)
                             ELSE ((IFNULL(dep.amtthismth,0) + IFNULL(dep.totamtpayable,0) / 12) / et.std)
                        END
                    )
                ELSE 0 END
            WHEN 'S' THEN IFNULL(et.std,0)
            ELSE mp.amtthismth
        END, 2)
    WHERE IFNULL(et.std,0) != 0
      AND IFNULL(et.status COLLATE utf8mb4_unicode_ci,'Active') <> 'Inactive'
      AND LEFT(IFNULL(we.gradelevel COLLATE utf8mb4_unicode_ci,'9999'),2) < '21';

    -- Insert new records where needed (bpay='Yes')
    INSERT INTO py_masterpayded (
        his_empno, his_type, amtthismth, totamtpayable, totpaidtodate,
        his_balance, initialloan, hisvar, payindic, nmth,
        month1, month2, month3, month4, month5, month6,
        month7, month8, month9, month10, month11, month12,
        createdby, datecreated
    )
    SELECT 
        we.empl_id COLLATE utf8mb4_unicode_ci,
        et.paymenttype COLLATE utf8mb4_unicode_ci,
        CASE WHEN et.perc COLLATE utf8mb4_unicode_ci = 'S' THEN IFNULL(et.std,0) ELSE 0 END,
        0.01,
        0, 0, 0, 0, '', 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        'SYSTEM S/W',
        NOW()
    FROM py_wkemployees we
    CROSS JOIN py_elementtype et
    LEFT JOIN py_masterpayded mp ON mp.his_empno COLLATE utf8mb4_unicode_ci = we.empl_id COLLATE utf8mb4_unicode_ci 
                                 AND mp.his_type COLLATE utf8mb4_unicode_ci = et.paymenttype COLLATE utf8mb4_unicode_ci
    WHERE et.bpay COLLATE utf8mb4_unicode_ci = 'Yes'
      AND IFNULL(et.std,0) != 0
      AND IFNULL(et.status COLLATE utf8mb4_unicode_ci,'Active') <> 'Inactive'
      AND LEFT(IFNULL(we.gradelevel COLLATE utf8mb4_unicode_ci,'9999'),2) < '21'
      AND mp.his_empno IS NULL;

    SET v_count = ROW_COUNT();

    INSERT INTO py_performance_log (procedure_name, process_year, process_month, records_processed, execution_time_ms, started_at, completed_at, status)
    VALUES ('py_updatepayroll_04_optimized', p_year, p_month, v_count, TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, v_start, NOW(), 'SUCCESS');

    COMMIT;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_updatepayroll_05_optimized` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_updatepayroll_05_optimized`(
    IN p_year INT,
    IN p_month TINYINT,
    IN p_globalcoy VARCHAR(6),
    IN p_salscale VARCHAR(3)
)
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_count INT DEFAULT 0;
    DECLARE v_freepay DECIMAL(15,6) DEFAULT 0;
    DECLARE v_currdate DATE;
    
    -- Variables to match legacy exactly
    DECLARE v_bt05_mth TINYINT;
    DECLARE v_bt05_year INT;
    DECLARE v_process_mth TINYINT;
    DECLARE v_process_year INT;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        INSERT INTO py_performance_log (procedure_name, status, started_at, completed_at, error_details)
        VALUES ('py_updatepayroll_05_optimized', 'FAILED', v_start, NOW(), 'Salary scale update failed');
        RESIGNAL;
    END;

    START TRANSACTION;

    -- ========================================================================
    -- STEP 1: Get BT05 current month/year (EXACTLY like legacy)
    -- ========================================================================
    -- Legacy: declare rst4 cursor for select mth, ord from py_stdrate where type='BT05'
    SELECT IFNULL(mth, 0), IFNULL(ord, 0) 
    INTO v_bt05_mth, v_bt05_year
    FROM py_stdrate 
    WHERE type = 'BT05'
    LIMIT 1;

    -- ========================================================================
    -- STEP 2: Add 1 to month to get processing month (EXACTLY like legacy)
    -- ========================================================================
    -- Legacy: set @kmth = isnull(@kmth,0) + 1
    SET v_process_mth = v_bt05_mth + 1;
    SET v_process_year = v_bt05_year;

    -- Handle December rollover (EXACTLY like legacy)
    -- Legacy: if @kmth > 12 begin set @pmth = '01'; set @pyear = cast(@kyear + 1 as varchar(4)) end
    IF v_process_mth > 12 THEN
        SET v_process_mth = 1;
        SET v_process_year = v_process_year + 1;
    END IF;

    -- Create currdate (EXACTLY like legacy)
    -- Legacy: set @currdate =@pmth + '/' +  '01/' + @pyear
    SET v_currdate = STR_TO_DATE(
        CONCAT(v_process_year, '-', LPAD(v_process_mth, 2, '0'), '-01'),
        '%Y-%m-%d'
    );

    -- ========================================================================
    -- STEP 3: Get free pay amount from tax table
    -- ========================================================================
    SELECT IFNULL(lowbound, 0) INTO v_freepay
    FROM py_tax
    WHERE inter = '999'
    LIMIT 1;

    -- ========================================================================
    -- STEP 4: Set inactive element types to zero
    -- ========================================================================
    UPDATE py_masterpayded mp
    JOIN py_elementType et ON mp.his_type COLLATE utf8mb4_unicode_ci = et.PaymentType COLLATE utf8mb4_unicode_ci
    SET mp.totamtpayable = 0,
        mp.amtthismth = 0
    WHERE et.Status COLLATE utf8mb4_unicode_ci = 'Inactive';

    -- ========================================================================
    -- STEP 5: Update amounts from salary scale (if enabled)
    -- ========================================================================
    IF p_salscale = 'Yes' THEN
        UPDATE py_masterpayded mp
        INNER JOIN py_wkemployees we ON mp.his_empno COLLATE utf8mb4_unicode_ci = we.empl_id COLLATE utf8mb4_unicode_ci
        INNER JOIN hicaddata.py_salaryscale ss ON ss.salcode COLLATE utf8mb4_unicode_ci = we.gradetype COLLATE utf8mb4_unicode_ci
                                     AND ss.saltype COLLATE utf8mb4_unicode_ci = mp.his_type COLLATE utf8mb4_unicode_ci
                                     AND ss.grade COLLATE utf8mb4_unicode_ci = LEFT(we.gradelevel COLLATE utf8mb4_unicode_ci, 2)
        SET mp.amtthismth = ROUND(
            CASE 
                -- ============================================================
                -- NAVY calculation with promotion date
                -- ============================================================
                WHEN p_globalcoy COLLATE utf8mb4_unicode_ci = 'NAVY' 
                     AND LENGTH(IFNULL(we.datepmted COLLATE utf8mb4_unicode_ci, '')) = 8 THEN
                    CASE 
                        -- Calculate step using EXACT SQL Server logic:
                        -- set @wstp = datediff(month, @waad, @currdate)
                        -- set @mhold = right(@gradelevel,2)
                        -- set @lvlstep = floor(@wstp / 12)
                        -- If @wstp % 12 = 0 And @lvlstep > 0 set @lvlstep = @lvlstep - 1
                        -- set @lvlstep = @lvlstep + @mhold
                        -- if @lvlstep < 1 set @lvlstep = 1
                        LEAST(
                            IFNULL(ss.step20, 20),  -- Max step from step20 column
                            GREATEST(1, 
                                CASE 
                                    -- If months % 12 = 0 AND floor > 0, subtract 1
                                    WHEN MOD(PERIOD_DIFF(DATE_FORMAT(v_currdate, '%Y%m'), DATE_FORMAT(STR_TO_DATE(we.datepmted, '%Y%m%d'), '%Y%m')), 12) = 0
                                         AND FLOOR(PERIOD_DIFF(DATE_FORMAT(v_currdate, '%Y%m'), DATE_FORMAT(STR_TO_DATE(we.datepmted, '%Y%m%d'), '%Y%m')) / 12) > 0
                                    THEN FLOOR(PERIOD_DIFF(DATE_FORMAT(v_currdate, '%Y%m'), DATE_FORMAT(STR_TO_DATE(we.datepmted, '%Y%m%d'), '%Y%m')) / 12) - 1
                                    ELSE FLOOR(PERIOD_DIFF(DATE_FORMAT(v_currdate, '%Y%m'), DATE_FORMAT(STR_TO_DATE(we.datepmted, '%Y%m%d'), '%Y%m')) / 12)
                                END + CAST(RIGHT(we.gradelevel COLLATE utf8mb4_unicode_ci, 2) AS UNSIGNED)
                            )
                        )
                        WHEN 1 THEN IFNULL(ss.step1, 0)
                        WHEN 2 THEN IFNULL(ss.step2, 0)
                        WHEN 3 THEN IFNULL(ss.step3, 0)
                        WHEN 4 THEN IFNULL(ss.step4, 0)
                        WHEN 5 THEN IFNULL(ss.step5, 0)
                        WHEN 6 THEN IFNULL(ss.step6, 0)
                        WHEN 7 THEN IFNULL(ss.step7, 0)
                        WHEN 8 THEN IFNULL(ss.step8, 0)
                        WHEN 9 THEN IFNULL(ss.step9, 0)
                        WHEN 10 THEN IFNULL(ss.step10, 0)
                        WHEN 11 THEN IFNULL(ss.step11, 0)
                        WHEN 12 THEN IFNULL(ss.step12, 0)
                        WHEN 13 THEN IFNULL(ss.step13, 0)
                        WHEN 14 THEN IFNULL(ss.step14, 0)
                        WHEN 15 THEN IFNULL(ss.step15, 0)
                        WHEN 16 THEN IFNULL(ss.step16, 0)
                        WHEN 17 THEN IFNULL(ss.step17, 0)
                        WHEN 18 THEN IFNULL(ss.step18, 0)
                        WHEN 19 THEN IFNULL(ss.step19, 0)
                        WHEN 20 THEN IFNULL(ss.step20, 0)
                        ELSE IFNULL(ss.step1, 0)
                    END
                
                -- ============================================================
                -- Standard calculation using gradelevel last 2 digits
                -- ============================================================
                ELSE
                    CASE CAST(RIGHT(we.gradelevel COLLATE utf8mb4_unicode_ci, 2) AS UNSIGNED)
                        WHEN 1 THEN IFNULL(ss.step1, 0)
                        WHEN 2 THEN IFNULL(ss.step2, 0)
                        WHEN 3 THEN IFNULL(ss.step3, 0)
                        WHEN 4 THEN IFNULL(ss.step4, 0)
                        WHEN 5 THEN IFNULL(ss.step5, 0)
                        WHEN 6 THEN IFNULL(ss.step6, 0)
                        WHEN 7 THEN IFNULL(ss.step7, 0)
                        WHEN 8 THEN IFNULL(ss.step8, 0)
                        WHEN 9 THEN IFNULL(ss.step9, 0)
                        WHEN 10 THEN IFNULL(ss.step10, 0)
                        WHEN 11 THEN IFNULL(ss.step11, 0)
                        WHEN 12 THEN IFNULL(ss.step12, 0)
                        WHEN 13 THEN IFNULL(ss.step13, 0)
                        WHEN 14 THEN IFNULL(ss.step14, 0)
                        WHEN 15 THEN IFNULL(ss.step15, 0)
                        WHEN 16 THEN IFNULL(ss.step16, 0)
                        WHEN 17 THEN IFNULL(ss.step17, 0)
                        WHEN 18 THEN IFNULL(ss.step18, 0)
                        WHEN 19 THEN IFNULL(ss.step19, 0)
                        WHEN 20 THEN IFNULL(ss.step20, 0)
                        ELSE IFNULL(ss.step1, 0)
                    END
            END / 12, 2),
        mp.totamtpayable = 0.001  -- Mark as processed
        WHERE mp.totamtpayable > 0
          AND LENGTH(we.gradelevel COLLATE utf8mb4_unicode_ci) = 4
          AND IFNULL(mp.payindic COLLATE utf8mb4_unicode_ci, 'P') <> 'X';
    END IF;

    -- ========================================================================
    -- STEP 6: Calculate free pay from BP element types
    -- ========================================================================
    SELECT IFNULL(v_freepay, 0) + IFNULL(SUM(et.freetax), 0)
    INTO v_freepay
    FROM py_elementType et
    WHERE LEFT(et.PaymentType COLLATE utf8mb4_unicode_ci, 2) = 'BP'
      AND IFNULL(et.Status COLLATE utf8mb4_unicode_ci, 'Active') <> 'Inactive'
      AND IFNULL(et.freetax, 0) > 0;

	-- ========================================================================
	-- STEP 7: Insert/Update FP90 (free pay) records for all employees
	-- ========================================================================
	IF p_globalcoy NOT IN ('NAVY', 'DIA') THEN
		INSERT INTO py_masterpayded (
			his_empno, his_type, amtthismth, totamtpayable, totpaidtodate,
			his_balance, initialloan, hisvar, payindic, nmth,
			month1, month2, month3, month4, month5, month6,
			month7, month8, month9, month10, month11, month12,
			createdby, datecreated
		)
		SELECT 
			we.empl_id COLLATE utf8mb4_unicode_ci,
			'FP90',
			0,
			v_freepay,
			0, 0, 0, 0, '', 0,
			0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
			'SYSTEM S/W',
			NOW()
		FROM py_wkemployees we
		WHERE NOT EXISTS (
			SELECT 1 FROM py_masterpayded mp 
			WHERE mp.his_empno COLLATE utf8mb4_unicode_ci = we.empl_id COLLATE utf8mb4_unicode_ci 
			AND mp.his_type = 'FP90'
		)
		ON DUPLICATE KEY UPDATE
			totamtpayable = v_freepay;

		SET v_count = ROW_COUNT();
	END IF;

    -- ========================================================================
    -- STEP 8: Log performance
    -- ========================================================================
    INSERT INTO py_performance_log (
        procedure_name, 
        process_year, 
        process_month, 
        records_processed, 
        execution_time_ms, 
        started_at, 
        completed_at, 
        status,
        error_details
    )
    VALUES (
        'py_updatepayroll_05_optimized', 
        v_process_year,
        v_process_mth,
        v_count, 
        TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, 
        v_start, 
        NOW(), 
        'SUCCESS',
        CONCAT('BT05: mth=', v_bt05_mth, ' year=', v_bt05_year, 
               ' | Processing: mth=', v_process_mth, ' year=', v_process_year,
               ' | currdate=', DATE_FORMAT(v_currdate, '%Y-%m-%d'))
    );

    COMMIT;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `py_update_payrollfiles` */;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci ;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `py_update_payrollfiles`(
    IN p_globalcoy VARCHAR(10),
    IN p_salscale VARCHAR(3)
)
BEGIN
    DECLARE v_month TINYINT DEFAULT 0;
    DECLARE v_year INT DEFAULT 0;
    DECLARE v_start DATETIME DEFAULT NOW();
    
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        INSERT INTO py_performance_log (procedure_name, status, started_at, completed_at, error_details)
        VALUES ('py_update_payrollfiles','FAILED', v_start, NOW(), 'Main orchestrator failed');
        RESIGNAL;
    END;
    
    -- Get current month from BT05
    SELECT mth, ord INTO v_month, v_year 
    FROM py_stdrate 
    WHERE type='BT05' 
    LIMIT 1;
    
    -- Delete from py_mastercum where his_type matches BT05 month
    DELETE FROM py_mastercum WHERE his_type = v_month;
    
    -- Execute procedures in correct order matching legacy
    CALL py_updatepayroll_00_optimized();
    CALL py_updatepayroll_02_optimized(v_year, v_month);
    CALL py_updatepayroll_05_optimized(v_year, v_month, p_globalcoy, p_salscale);
    CALL py_updatepayroll_01_optimized(v_year, v_month);
    CALL py_updatepayroll_03_optimized(v_month);
    CALL py_updatepayroll_04_optimized(v_year, v_month);
    
    INSERT INTO py_performance_log (procedure_name, execution_time_ms, started_at, completed_at, status)
    VALUES ('py_update_payrollfiles', TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, v_start, NOW(), 'SUCCESS');
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ;
/*!50003 DROP PROCEDURE IF EXISTS `sp_calculate_01_complete_optimized` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `sp_calculate_01_complete_optimized`(
IN p_user VARCHAR(50),
IN p_batch_size INT,
IN p_globalcoy VARCHAR(10),
IN p_gtaxed VARCHAR(3)
)
proc_end: BEGIN

DECLARE v_start DATETIME DEFAULT NOW();
DECLARE v_year INT;
DECLARE v_month TINYINT;
DECLARE v_prev_month TINYINT;
DECLARE v_total INT DEFAULT 0;
DECLARE v_offset INT DEFAULT 0;
DECLARE v_processed INT DEFAULT 0;
DECLARE v_batch_count INT DEFAULT 0;
DECLARE v_curdate DATE;
DECLARE v_perdiff INT DEFAULT 0;
DECLARE v_mincard DECIMAL(15,2) DEFAULT 0;
DECLARE v_freecard DECIMAL(15,2) DEFAULT 0;
DECLARE v_cumval DECIMAL(15,2) DEFAULT 0;
DECLARE v_exec_time BIGINT;
DECLARE v_max_row   INT DEFAULT 0;
DECLARE v_cur_row   INT DEFAULT 1;
DECLARE v_r_empno   VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
DECLARE v_r_type    VARCHAR(7)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
DECLARE v_wresult   DECIMAL(19,4);
DECLARE v_retcode   TINYINT;

-- ==========================
-- EXIT HANDLER FOR FAILURE
-- ==========================
DECLARE EXIT HANDLER FOR SQLEXCEPTION
BEGIN
GET DIAGNOSTICS CONDITION 1
@sqlstate = RETURNED_SQLSTATE, 
@errno = MYSQL_ERRNO, 
@text = MESSAGE_TEXT;

ROLLBACK;

UPDATE py_process_control 
   SET status='FAILED', error_message=CONCAT('Error ', @errno, ': ', @text)
 WHERE process_year=COALESCE(v_year,0) AND process_month=COALESCE(v_month,0);
 
INSERT INTO py_performance_log (procedure_name, process_year, process_month, status, started_at, completed_at, error_details)
VALUES ('sp_calculate_01_complete_optimized', COALESCE(v_year,0), COALESCE(v_month,0), 'FAILED', v_start, NOW(), 
CONCAT('Error ', @errno, ': ', @text, ' by ', COALESCE(p_user,'')));

SELECT 'FAILED' AS status, CONCAT('Error ', @errno, ': ', @text) AS error_message;
END;

START TRANSACTION;

-- =====================================
-- 1) DETERMINE PERIOD & INITIALIZE
-- =====================================
SELECT COALESCE(ord, YEAR(CURDATE())), COALESCE(mth, MONTH(CURDATE())), COALESCE(pmth, MONTH(CURDATE())-1)
INTO v_year, v_month, v_prev_month
FROM py_stdrate WHERE type='BT05' LIMIT 1;

IF v_year IS NULL OR v_month IS NULL THEN
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BT05 not set in py_stdrate';
END IF;

-- Get period difference threshold
SELECT COALESCE(sat, 0) INTO v_perdiff FROM py_stdrate WHERE type='BT04' LIMIT 1;

-- Calculate current period end date (CRITICAL FIX - matches SQL Server logic)
IF v_month < 12 THEN
SET v_curdate = LAST_DAY(STR_TO_DATE(CONCAT(v_year, '-', v_month, '-01'), '%Y-%m-%d'));
ELSE
SET v_curdate = LAST_DAY(CONCAT(v_year, '-', v_month, '-01'));
END IF;

-- Get tax parameters
SELECT COALESCE(val, 0), COALESCE(lowbound, 0), COALESCE(cumval, 0)
INTO v_mincard, v_freecard, v_cumval
FROM py_tax WHERE inter=999 LIMIT 1;

-- Ensure safe batch size
IF p_batch_size IS NULL OR p_batch_size <= 0 THEN
SET p_batch_size = 500;
END IF;

-- Update status flag
UPDATE py_stdrate SET sun=999 WHERE type='BT05';

-- Clear temp tables
DELETE FROM py_tempnsitf WHERE work_station=p_user;

-- =====================================
-- 2) GET TOTAL EMPLOYEES
-- =====================================
SELECT COUNT(*) INTO v_total 
FROM py_wkemployees;

IF v_total = 0 THEN
INSERT INTO py_process_control (process_year, process_month, status, phase, started_by, started_date)
VALUES (v_year, v_month, 'NO_RECORDS', 'CALCULATION', p_user, NOW())
ON DUPLICATE KEY UPDATE status='NO_RECORDS', phase='CALCULATION', started_by=p_user, started_date=NOW();

INSERT INTO py_performance_log (procedure_name, process_year, process_month, records_processed, 
execution_time_ms, started_at, completed_at, status)
VALUES ('sp_calculate_01_complete_optimized', v_year, v_month, 0, 
TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000, v_start, NOW(), 'NO_RECORDS');

COMMIT;
SELECT 'NO_RECORDS' AS status;
LEAVE proc_end;
END IF;

-- =====================================
-- 3) PROCESS EMPLOYEES IN BATCHES
-- =====================================

-- Create all temp tables ONCE before the loop
CREATE TEMPORARY TABLE tmp_batch_employees (
    empl_id      VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    payrollclass VARCHAR(3)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    gradelevel   VARCHAR(4)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    gradetype    VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    dateleft     VARCHAR(8)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    dateempl     VARCHAR(8)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    taxed        VARCHAR(3)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    rent_subsidy VARCHAR(3)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    nomth        INT,
    noofmth      INT,
    taxbf        VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    PRIMARY KEY (empl_id)
) ENGINE=MEMORY;

CREATE TEMPORARY TABLE tmp_elements (
    empl_id       VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    his_type      VARCHAR(7)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    amtthismth    DECIMAL(20,4),
    totamtpayable DECIMAL(20,4),
    totpaidtodate DECIMAL(20,4),
    nmth          INT,
    payindic      VARCHAR(1)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    initialloan   DECIMAL(20,4),
    hisvar        DECIMAL(20,4),
    PRIMARY KEY (empl_id, his_type),
    INDEX idx_type (his_type)
) ENGINE=MEMORY;

CREATE TEMPORARY TABLE tmp_element_meta (
    PaymentType VARCHAR(7)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    pmonth      INT,
    payfreq     VARCHAR(1)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    perc        VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    status      VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    std         DECIMAL(20,4),
    PRIMARY KEY (PaymentType)
) ENGINE=MEMORY;

CREATE TEMPORARY TABLE tmp_prev_cum (
    empl_id     VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    roundup     DECIMAL(20,4),
    grosstodate DECIMAL(20,4),
    taxtodate   DECIMAL(20,4),
    netmth      DECIMAL(20,4),
    nettodate   DECIMAL(20,4),
    grossmth    DECIMAL(20,4),
    PRIMARY KEY (empl_id)
) ENGINE=MEMORY;

CREATE TEMPORARY TABLE tmp_calc (
    empl_id        VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    his_type       VARCHAR(7)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    calc_amt       DECIMAL(20,4),
    new_totpaid    DECIMAL(20,4),
    new_totpayable DECIMAL(20,4),
    new_nmth       INT,
    new_loan       DECIMAL(20,4),
    PRIMARY KEY (empl_id, his_type)
) ENGINE=INNODB;

CREATE TEMPORARY TABLE tmp_totals (
    empl_id  VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    paymth   DECIMAL(20,4),
    frepay   DECIMAL(20,4),
    dedble   DECIMAL(20,4),
    notaxble DECIMAL(20,4),
    loanpaid DECIMAL(20,4),
    PRIMARY KEY (empl_id)
) ENGINE=MEMORY;

CREATE TEMPORARY TABLE tmp_tax (
    empl_id     VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    grosstodate DECIMAL(20,4),
    taxfreepay  DECIMAL(20,4),
    taxable     DECIMAL(20,4),
    taxtodate   DECIMAL(20,4),
    taxmth      DECIMAL(20,4),
    PRIMARY KEY (empl_id)
) ENGINE=MEMORY;

CREATE TEMPORARY TABLE tmp_net (
    empl_id VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    netpay  DECIMAL(20,4),
    netdiff INT,
    roundup DECIMAL(20,4),
    PRIMARY KEY (empl_id)
) ENGINE=MEMORY;

-- Load element meta ONCE here — it never changes during the run
INSERT INTO tmp_element_meta
	SELECT 
	PaymentType, 
	COALESCE(NULLIF(pmonth, ''), 0), -- <-- FIXED: Handle empty string in pmonth
	payfreq, 
	perc, 
	status, 
	COALESCE(std,0)
FROM py_elementType;

batch_loop: WHILE v_offset < v_total DO

-- ====================================
-- 3A) TRUNCATE BATCH WORKING TABLES
-- ====================================
TRUNCATE TABLE tmp_batch_employees;

-- Get batch of employees
INSERT INTO tmp_batch_employees (empl_id, payrollclass, gradelevel, gradetype, dateleft, dateempl, taxed, rent_subsidy, nomth, noofmth, taxbf)
SELECT we.empl_id, we.payrollclass, we.gradelevel, we.gradetype, we.dateleft, we.dateempl, we.taxed, we.rent_subsidy, 1, 0, 'ARREARS'
FROM py_wkemployees we
ORDER BY we.empl_id
LIMIT p_batch_size OFFSET v_offset;

SET v_batch_count = ROW_COUNT();
IF v_batch_count = 0 THEN
LEAVE batch_loop;
END IF;

-- CRITICAL FIX: Calculate nomth and noofmth matching SQL Server logic exactly

-- Fix the noofmth calculation - it should be capped properly

-- In your tmp_batch_employees UPDATE statement
UPDATE tmp_batch_employees tbe
LEFT JOIN py_header ph ON ph.empl_id COLLATE utf8mb4_unicode_ci = tbe.empl_id
SET 
    tbe.nomth = COALESCE(ph.nomth, 1),
    tbe.noofmth = 
        CASE
            -- CRITICAL FIX: If no py_header record, set noofmth = 0 (matches legacy)
            WHEN ph.empl_id IS NULL THEN
                0  -- No header = no proration
            
            -- ADVANCE: Use nomth * 22
            WHEN COALESCE(ph.nomth, 0) > 0 THEN
                LEAST(COALESCE(ph.nomth, 1), 12) * 22

            -- ARREARS: Calculate working days
            ELSE
                GREATEST(0,
                    LEAST(264,
                        FLOOR((DATEDIFF(LAST_DAY(v_curdate), COALESCE(
                            STR_TO_DATE(TRIM(ph.effdate), '%Y%m%d'),
                            STR_TO_DATE(TRIM(ph.effdate), '%d%m%Y'),
                            LAST_DAY(v_curdate) 
                        )) + 1.0) / 7) * 5 +
                        CASE 
                            WHEN MOD((DATEDIFF(LAST_DAY(v_curdate), COALESCE(
                                STR_TO_DATE(TRIM(ph.effdate), '%Y%m%d'),
                                STR_TO_DATE(TRIM(ph.effdate), '%d%m%Y'),
                                LAST_DAY(v_curdate)
                            )) + 1), 7) > 5 
                            THEN 5
                            ELSE MOD((DATEDIFF(LAST_DAY(v_curdate), COALESCE(
                                STR_TO_DATE(TRIM(ph.effdate), '%Y%m%d'),
                                STR_TO_DATE(TRIM(ph.effdate), '%d%m%Y'),
                                LAST_DAY(v_curdate)
                            )) + 1), 7)
                        END
                    )
                )
        END,
    tbe.taxbf = CASE 
        WHEN ph.empl_id IS NULL THEN 'ARREARS'  -- No header = ARREARS
        WHEN COALESCE(ph.nomth, 0) = 0 THEN 'ARREARS' 
        ELSE 'ADVANCE' 
    END;

-- ====================================
-- 3B) LOAD PAYMENT DATA FOR BATCH
-- ====================================
TRUNCATE TABLE tmp_elements;

INSERT INTO tmp_elements
SELECT mp.his_empno, mp.his_type, 
   COALESCE(mp.amtthismth,0), COALESCE(mp.totamtpayable,0), COALESCE(mp.totpaidtodate,0),
   COALESCE(mp.nmth,0), mp.payindic, COALESCE(mp.initialloan,0), COALESCE(mp.hisvar,0)
FROM py_masterpayded mp
WHERE mp.his_empno IN (SELECT empl_id FROM tmp_batch_employees);

-- Get previous month cumulative
TRUNCATE TABLE tmp_prev_cum;

INSERT INTO tmp_prev_cum
SELECT mc.his_empno, 
   COALESCE(mc.his_roundup,0), COALESCE(mc.his_grosstodate,0),
   COALESCE(mc.his_taxtodate,0), COALESCE(mc.his_netmth,0), 
   COALESCE(mc.his_nettodate,0), COALESCE(mc.his_grossmth,0)
FROM py_mastercum mc
WHERE mc.his_type = v_prev_month
  AND mc.his_empno IN (SELECT empl_id FROM tmp_batch_employees);

-- ====================================
-- 3C) CALCULATE AMOUNTS
-- ====================================
TRUNCATE TABLE tmp_calc;

-- This section needs to be completely rewritten to match SQL Server logic exactly

INSERT INTO tmp_calc
SELECT 
    te.empl_id,
    te.his_type,
    CAST(
        CASE
            -- ============================================
            -- CRITICAL FIX: Preserve step 05 calculations
            -- If totamtpayable is 0.00 (from 0.001 rounded) 
            -- AND amtthismth already has a value,
            -- keep that value (don't recalculate)
            -- ============================================
            WHEN te.totamtpayable > 0 
                 AND te.totamtpayable <= 0.1 
                 AND te.amtthismth > 0 THEN
                te.amtthismth + CAST(te.hisvar AS DECIMAL(20,4))
            
            -- FP Types: Free pay proration (unchanged)
            WHEN LEFT(te.his_type, 2) = 'FP' THEN
                CASE
                    WHEN v_prev_month > v_month OR COALESCE(be.dateempl,'0') = '0' THEN
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) * v_month / 12)
                    ELSE
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) * LEAST(
                            CASE 
                                WHEN FLOOR(DATEDIFF(v_curdate, COALESCE(
                                    STR_TO_DATE(TRIM(be.dateempl), '%Y%m%d'),
                                    STR_TO_DATE(TRIM(be.dateempl), '%d%m%Y'),
                                    STR_TO_DATE('19900101', '%Y%m%d')
                                )) / 30) < 0
                                THEN v_month + FLOOR(DATEDIFF(v_curdate, COALESCE(
                                    STR_TO_DATE(TRIM(be.dateempl), '%Y%m%d'),
                                    STR_TO_DATE(TRIM(be.dateempl), '%d%m%Y'),
                                    STR_TO_DATE('19900101', '%Y%m%d')
                                )) / 30)
                                ELSE FLOOR(DATEDIFF(v_curdate, COALESCE(
                                    STR_TO_DATE(TRIM(be.dateempl), '%Y%m%d'),
                                    STR_TO_DATE(TRIM(be.dateempl), '%d%m%Y'),
                                    STR_TO_DATE('19900101', '%Y%m%d')
                                )) / 30)
                            END,
                            v_month
                        ) / 12)
                END

            -- PL/Loan Types: Installment + Interest (unchanged)
            WHEN LEFT(te.his_type, 2) = 'PL' OR te.payindic = 'L' THEN
                CASE 
                    WHEN te.totamtpayable > 0 AND te.nmth > 0 THEN
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) * 
                            LEAST(
                                GREATEST(1, FLOOR(be.noofmth / 22) + 1),
                                te.nmth
                            ) / te.nmth) +
                        CAST(te.hisvar AS DECIMAL(20,4)) +
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) * COALESCE(em.std, 0) / 1200)
                    ELSE CAST(te.hisvar AS DECIMAL(20,4))
                END

            -- Time-based (T) (unchanged)
            WHEN te.payindic = 'T' THEN
                CASE 
                    WHEN te.totamtpayable > 0 AND te.nmth > 0 THEN
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) * 
                            LEAST(
                                GREATEST(1, FLOOR(be.noofmth / 22) + 1),
                                te.nmth
                            ) / te.nmth) + 
                        CAST(te.hisvar AS DECIMAL(20,4))
                    ELSE CAST(te.hisvar AS DECIMAL(20,4))
                END

            -- Prorated (X, P, or blank)
            WHEN te.payindic IN ('X', 'P', '') OR te.payindic IS NULL THEN
                CASE 
                    WHEN te.totamtpayable > 0.1 THEN
                        -- START with existing amtthismth, THEN add new calculation
                        CAST(te.amtthismth AS DECIMAL(20,4)) +
                        CASE
                            -- ARREARS: Apply proration for catch-up
                            WHEN be.taxbf = 'ARREARS' THEN
                                (CAST(te.totamtpayable AS DECIMAL(20,4)) / 12) + 
                                (CAST(te.totamtpayable AS DECIMAL(20,4)) * be.noofmth / 264) + 
                                CAST(te.hisvar AS DECIMAL(20,4))
                            
                            -- ADVANCE: Only base monthly amount (no proration)
                            ELSE
                                (CAST(te.totamtpayable AS DECIMAL(20,4)) / 12) + 
                                CAST(te.hisvar AS DECIMAL(20,4))
                        END
                    ELSE 
                        CAST(te.hisvar AS DECIMAL(20,4))  -- For totamtpayable <= 0.1
                END

            ELSE CAST(te.amtthismth AS DECIMAL(20,4)) + CAST(te.hisvar AS DECIMAL(20,4))
        END
    AS DECIMAL(20,4)) as calc_amt,

-- New totpaidtodate - ALWAYS accumulate
CAST(
CASE
    -- Preserve if already set by step 05
    WHEN te.totamtpayable > 0 AND te.totamtpayable <= 0.1 AND te.amtthismth > 0 THEN
        te.totpaidtodate + te.amtthismth + CAST(te.hisvar AS DECIMAL(20,4))
    
    WHEN LEFT(te.his_type, 2) = 'FP' THEN
        CAST(te.totpaidtodate AS DECIMAL(20,4)) +
        CASE
            WHEN v_prev_month > v_month OR COALESCE(be.dateempl,'0') = '0' THEN
                (CAST(te.totamtpayable AS DECIMAL(20,4)) * v_month / 12)
            ELSE
                (CAST(te.totamtpayable AS DECIMAL(20,4)) * LEAST(
                    CASE 
                        WHEN FLOOR(DATEDIFF(v_curdate, COALESCE(
                            STR_TO_DATE(TRIM(be.dateempl), '%Y%m%d'),
                            STR_TO_DATE(TRIM(be.dateempl), '%d%m%Y'),
                            STR_TO_DATE('19900101', '%Y%m%d')
                        )) / 30) < 0
                        THEN v_month + FLOOR(DATEDIFF(v_curdate, COALESCE(
                            STR_TO_DATE(TRIM(be.dateempl), '%Y%m%d'),
                            STR_TO_DATE(TRIM(be.dateempl), '%d%m%Y'),
                            STR_TO_DATE('19900101', '%Y%m%d')
                        )) / 30)
                        ELSE FLOOR(DATEDIFF(v_curdate, COALESCE(
                            STR_TO_DATE(TRIM(be.dateempl), '%Y%m%d'),
                            STR_TO_DATE(TRIM(be.dateempl), '%d%m%Y'),
                            STR_TO_DATE('19900101', '%Y%m%d')
                        )) / 30)
                    END,
                    v_month
                ) / 12)
        END
    
    WHEN LEFT(te.his_type, 2) = 'PL' OR te.payindic = 'L' THEN
        CAST(te.totpaidtodate AS DECIMAL(20,4)) +
        CASE WHEN te.totamtpayable > 0 AND te.nmth > 0 THEN
            (CAST(te.totamtpayable AS DECIMAL(20,4)) * 
                LEAST(
                    GREATEST(1, FLOOR(be.noofmth / 22) + 1),
                    te.nmth
                ) / te.nmth) +
            CAST(te.hisvar AS DECIMAL(20,4)) +
            (CAST(te.totamtpayable AS DECIMAL(20,4)) * COALESCE(em.std, 0) / 1200)
        ELSE CAST(te.hisvar AS DECIMAL(20,4)) END
    
    WHEN te.payindic = 'T' THEN
        CAST(te.totpaidtodate AS DECIMAL(20,4)) +
        CASE WHEN te.totamtpayable > 0 AND te.nmth > 0 THEN
            (CAST(te.totamtpayable AS DECIMAL(20,4)) * 
                LEAST(
                    GREATEST(1, FLOOR(be.noofmth / 22) + 1),
                    te.nmth
                ) / te.nmth) + 
            CAST(te.hisvar AS DECIMAL(20,4))
        ELSE CAST(te.hisvar AS DECIMAL(20,4)) END
    
        WHEN te.payindic IN ('X', 'P', '') OR te.payindic IS NULL THEN
        CAST(te.totpaidtodate AS DECIMAL(20,4)) +
        CASE 
            WHEN te.totamtpayable > 0.1 THEN
                -- FIX: Add existing amtthismth PLUS new calculation
                CAST(te.amtthismth AS DECIMAL(20,4)) +
                CASE
                    WHEN be.taxbf = 'ARREARS' THEN
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) / 12) + 
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) * be.noofmth / 264) + 
                        CAST(te.hisvar AS DECIMAL(20,4))
                    ELSE
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) / 12) + 
                        CAST(te.hisvar AS DECIMAL(20,4))
                END
            ELSE 
                CAST(te.hisvar AS DECIMAL(20,4))
        END
    
    ELSE 
        -- For other types with totamtpayable > 0.1, add amtthismth base
        CAST(te.totpaidtodate AS DECIMAL(20,4)) + 
        CASE
            WHEN te.totamtpayable > 0.1 THEN
                CAST(te.amtthismth AS DECIMAL(20,4)) +
                CASE
                    WHEN be.taxbf = 'ARREARS' THEN
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) / 12) + 
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) * be.noofmth / 264) + 
                        CAST(te.hisvar AS DECIMAL(20,4))
                    ELSE
                        (CAST(te.totamtpayable AS DECIMAL(20,4)) / 12) + 
                        CAST(te.hisvar AS DECIMAL(20,4))
                END
            ELSE 
                CAST(te.hisvar AS DECIMAL(20,4))
        END
END
AS DECIMAL(20,4)) as new_totpaid,

-- New totamtpayable
CAST(
CASE
    -- ============================================
    -- CRITICAL: Preserve step 05 marker value
    -- If totamtpayable <= 0.1, keep it unchanged
    -- ============================================
    WHEN te.totamtpayable > 0 AND te.totamtpayable <= 0.1 THEN
        te.totamtpayable  -- Keep 0.001 or 0.01 marker
    
    WHEN LEFT(te.his_type, 2) = 'PL' OR te.payindic IN ('L', 'T') THEN
        CASE WHEN te.totamtpayable > 0 AND te.nmth > 0 THEN
            CAST(te.totamtpayable AS DECIMAL(20,4)) - 
            ((CAST(te.totamtpayable AS DECIMAL(20,4)) * 
                LEAST(
                    CASE 
                        WHEN FLOOR(be.noofmth / 22) >= 0 THEN FLOOR(be.noofmth / 22) + 1
                        ELSE 1
                    END, 
                    te.nmth
                ) / te.nmth) + CAST(te.hisvar AS DECIMAL(20,4)))
        ELSE CAST(te.totamtpayable AS DECIMAL(20,4)) END
    
    ELSE 
        CAST(te.totamtpayable AS DECIMAL(20,4))
END
AS DECIMAL(20,4)) as new_totpayable,

-- New nmth
CASE
WHEN LEFT(te.his_type, 2) = 'PL' OR te.payindic IN ('L', 'T') THEN
CASE WHEN te.nmth > 0 THEN
    te.nmth - LEAST(
        CASE 
            WHEN FLOOR(be.noofmth / 22) >= 0 THEN FLOOR(be.noofmth / 22) + 1
            ELSE 1
        END, 
        te.nmth
    )
ELSE te.nmth END
ELSE te.nmth
END as new_nmth,

-- Loan balance
CAST(
CASE WHEN te.payindic = 'L' AND te.totpaidtodate = 0 
 THEN te.totamtpayable
 ELSE te.initialloan
END
AS DECIMAL(20,4)) as new_loan

FROM tmp_elements te
INNER JOIN tmp_batch_employees be 
ON be.empl_id = te.empl_id
LEFT JOIN tmp_element_meta em ON em.PaymentType = te.his_type;

-- ====================================
-- Step 2: ACCUMULATE totpaidtodate (ADD THIS NEW UPDATE)
-- ====================================
/*UPDATE tmp_calc tc
INNER JOIN tmp_elements te 
    ON te.empl_id COLLATE utf8mb4_unicode_ci = tc.empl_id COLLATE utf8mb4_unicode_ci
    AND te.his_type COLLATE utf8mb4_unicode_ci = tc.his_type COLLATE utf8mb4_unicode_ci
SET tc.new_totpaid = CAST(te.totpaidtodate AS DECIMAL(20,4)) + CAST(tc.calc_amt AS DECIMAL(20,4));*/


-- Apply rank-based amounts (perc='R') - EXCLUDING rent items (PT306, PR302, PR307)
-- Rent items are handled separately by py_get_value
UPDATE tmp_calc tc
INNER JOIN tmp_batch_employees be ON be.empl_id = tc.empl_id
INNER JOIN tmp_element_meta em ON em.PaymentType = tc.his_type
INNER JOIN py_payperrank pr ON pr.one_type = tc.his_type
SET tc.calc_amt = CASE 
    WHEN EXISTS(SELECT 1 FROM tmp_elements te2 WHERE te2.empl_id = tc.empl_id AND te2.his_type = tc.his_type AND (te2.payindic = 'X' OR te2.totamtpayable = 0))
    THEN 0
    ELSE CASE LEFT(be.gradelevel, 2)
        WHEN '01' THEN COALESCE(pr.one_amount01, tc.calc_amt)
        WHEN '02' THEN COALESCE(pr.one_amount02, tc.calc_amt)
        WHEN '03' THEN COALESCE(pr.one_amount03, tc.calc_amt)
        WHEN '04' THEN COALESCE(pr.one_amount04, tc.calc_amt)
        WHEN '05' THEN COALESCE(pr.one_amount05, tc.calc_amt)
        WHEN '06' THEN COALESCE(pr.one_amount06, tc.calc_amt)
        WHEN '07' THEN COALESCE(pr.one_amount07, tc.calc_amt)
        WHEN '08' THEN COALESCE(pr.one_amount08, tc.calc_amt)
        WHEN '09' THEN COALESCE(pr.one_amount09, tc.calc_amt)
        WHEN '10' THEN COALESCE(pr.one_amount10, tc.calc_amt)
        WHEN '11' THEN COALESCE(pr.one_amount11, tc.calc_amt)
        WHEN '12' THEN COALESCE(pr.one_amount12, tc.calc_amt)
        WHEN '13' THEN COALESCE(pr.one_amount13, tc.calc_amt)
        WHEN '14' THEN COALESCE(pr.one_amount14, tc.calc_amt)
        WHEN '15' THEN COALESCE(pr.one_amount15, tc.calc_amt)
        WHEN '16' THEN COALESCE(pr.one_amount16, tc.calc_amt)
        WHEN '17' THEN COALESCE(pr.one_amount17, tc.calc_amt)
        WHEN '18' THEN COALESCE(pr.one_amount18, tc.calc_amt)
        WHEN '19' THEN COALESCE(pr.one_amount19, tc.calc_amt)
        WHEN '20' THEN COALESCE(pr.one_amount20, tc.calc_amt)
        WHEN '21' THEN COALESCE(pr.one_amount21, tc.calc_amt)
        WHEN '22' THEN COALESCE(pr.one_amount22, tc.calc_amt)
        ELSE tc.calc_amt
    END
END
WHERE em.perc = 'R' 
  AND be.gradelevel < '2101'
  AND tc.his_type NOT IN ('PT306', 'PR302', 'PR307');  -- EXCLUDE rent items

-- Apply rent subsidy logic
-- ===========================================================
-- RENT SUBSIDY LOGIC
-- ===========================================================

-- STEP 1: Zero out ALL rent items first (clean slate)
UPDATE tmp_calc tc
INNER JOIN tmp_batch_employees be ON be.empl_id COLLATE utf8mb4_unicode_ci = tc.empl_id COLLATE utf8mb4_unicode_ci
SET tc.calc_amt = 0
WHERE tc.his_type COLLATE utf8mb4_unicode_ci IN ('PT306', 'PR302', 'PR307', 'PR310');

-- STEP 2: Create staging table for rent items to process
DROP TEMPORARY TABLE IF EXISTS tmp_rent_to_process;

CREATE TEMPORARY TABLE tmp_rent_to_process (
    empl_id VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    payment_type VARCHAR(7) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    PRIMARY KEY (empl_id, payment_type)
) ENGINE=INNODB;

-- Insert PT306 for employees with subsidy (Officers and WO/Ratings)
INSERT INTO tmp_rent_to_process (empl_id, payment_type)
SELECT be.empl_id COLLATE utf8mb4_unicode_ci, 'PT306'
FROM tmp_batch_employees be
WHERE be.gradelevel COLLATE utf8mb4_unicode_ci < '2100'
  AND COALESCE(be.rent_subsidy COLLATE utf8mb4_unicode_ci, 'No') = 'Yes';

-- Insert PR302 for Officers without subsidy
INSERT INTO tmp_rent_to_process (empl_id, payment_type)
SELECT be.empl_id COLLATE utf8mb4_unicode_ci, 'PR302'
FROM tmp_batch_employees be
WHERE be.payrollclass COLLATE utf8mb4_unicode_ci = '1'
  AND COALESCE(be.rent_subsidy COLLATE utf8mb4_unicode_ci, 'No') <> 'Yes'
  AND be.gradelevel COLLATE utf8mb4_unicode_ci < '2100';

-- Insert PR307 for Officers without subsidy
INSERT INTO tmp_rent_to_process (empl_id, payment_type)
SELECT be.empl_id COLLATE utf8mb4_unicode_ci, 'PR307'
FROM tmp_batch_employees be
WHERE be.payrollclass COLLATE utf8mb4_unicode_ci = '1'
  AND COALESCE(be.rent_subsidy COLLATE utf8mb4_unicode_ci, 'No') <> 'Yes'
  AND be.gradelevel COLLATE utf8mb4_unicode_ci < '2100';

-- STEP 3: Process rent items via WHILE loop (no cursor overhead)
DROP TEMPORARY TABLE IF EXISTS tmp_rent_work;
CREATE TEMPORARY TABLE tmp_rent_work (
    row_id     INT AUTO_INCREMENT PRIMARY KEY,
    empl_id    VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    pay_type   VARCHAR(7)  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    result_amt DECIMAL(19,4) DEFAULT 0
) ENGINE=MEMORY;

INSERT INTO tmp_rent_work (empl_id, pay_type)
SELECT empl_id, payment_type
FROM tmp_rent_to_process;

SET v_cur_row = 1;
SELECT COUNT(*) INTO v_max_row FROM tmp_rent_work;

WHILE v_cur_row <= v_max_row DO

    SELECT empl_id, pay_type
    INTO   v_r_empno, v_r_type
    FROM   tmp_rent_work
    WHERE  row_id = v_cur_row;

    CALL py_get_value(v_r_empno, v_r_type, v_wresult, v_retcode);

    UPDATE tmp_rent_work
    SET    result_amt = COALESCE(v_wresult, 0)
    WHERE  row_id = v_cur_row;

    SET v_cur_row = v_cur_row + 1;

END WHILE;

-- Write all results back in one shot
UPDATE tmp_calc tc
INNER JOIN tmp_rent_work rw
        ON rw.empl_id = tc.empl_id
       AND rw.pay_type = tc.his_type
SET tc.calc_amt = rw.result_amt;

DROP TEMPORARY TABLE IF EXISTS tmp_rent_work;
DROP TEMPORARY TABLE IF EXISTS tmp_rent_to_process;

-- PR310 stays at 0 for everyone (already zeroed in Step 1)

-- Apply inactive status
UPDATE tmp_calc tc
INNER JOIN tmp_element_meta em ON em.PaymentType = tc.his_type
SET tc.calc_amt = 0
WHERE em.status = 'Inactive';

-- CRITICAL FIX: Check exclusive allowances

-- 1. Create a copy of tmp_calc for the low-priority side (tcl)
DROP TEMPORARY TABLE IF EXISTS tmp_calc_L;
-- Copy the structure
CREATE TEMPORARY TABLE tmp_calc_L LIKE tmp_calc; 
-- Copy the data
INSERT INTO tmp_calc_L SELECT * FROM tmp_calc;

-- Create temporary staging table to avoid reopening tmp_calc
DROP TEMPORARY TABLE IF EXISTS tmp_exclusive_check;

CREATE TEMPORARY TABLE tmp_exclusive_check (
 empl_id VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
 typeH VARCHAR(7) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
 typeL VARCHAR(7) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
 typeH_amt DECIMAL(20,4),  -- ← INCREASED
 typeL_amt DECIMAL(20,4),  -- ← INCREASED
 PRIMARY KEY (empl_id, typeH, typeL)
) ENGINE=INNODB;

-- Find all exclusive conflicts
INSERT INTO tmp_exclusive_check (empl_id, typeH, typeL, typeH_amt, typeL_amt)
SELECT 
 tch.empl_id,
 tch.his_type AS typeH,
 tcl.his_type AS typeL,
 tch.calc_amt AS typeH_amt,
 tcl.calc_amt AS typeL_amt
FROM tmp_calc tch
INNER JOIN py_exclusiveType ex ON ex.typeH = tch.his_type
-- **NEW: Join to the dedicated copy (tmp_calc_L) instead of re-opening tmp_calc**
INNER JOIN tmp_calc_L tcl ON tcl.empl_id = tch.empl_id AND tcl.his_type = ex.typeL
WHERE tch.calc_amt > 0 AND tcl.calc_amt > 0;

-- Log conflicts to py_tempnsitf
INSERT INTO py_tempnsitf (empl_no, nsitf, emol, work_station)
SELECT empl_id, typeH, typeL_amt, p_user
FROM tmp_exclusive_check;

-- Zero out lower priority (typeL when typeH exists)
UPDATE tmp_calc tc
INNER JOIN tmp_exclusive_check exc ON exc.empl_id = tc.empl_id AND exc.typeL = tc.his_type
SET tc.calc_amt = 0;

-- Cleanup
DROP TEMPORARY TABLE IF EXISTS tmp_exclusive_check;
-- Cleanup the newly created temporary table
DROP TEMPORARY TABLE IF EXISTS tmp_calc_L;

-- ====================================
-- PAYMENT FREQUENCY CHECK
-- ====================================
UPDATE tmp_calc tc
INNER JOIN tmp_element_meta em 
    ON em.PaymentType COLLATE utf8mb4_unicode_ci = tc.his_type COLLATE utf8mb4_unicode_ci
SET tc.calc_amt = CASE
    WHEN COALESCE(em.payfreq, 'M') = 'M' OR em.payfreq = '' OR em.payfreq IS NULL THEN tc.calc_amt
    WHEN em.pmonth = v_month THEN
        CASE 
            WHEN em.payfreq = 'H' THEN tc.calc_amt * 6
            WHEN em.payfreq = 'Q' THEN tc.calc_amt * 3
            WHEN em.payfreq = 'B' THEN tc.calc_amt * 2
            WHEN em.payfreq = 'A' THEN tc.calc_amt * 12
            ELSE tc.calc_amt
        END
    ELSE 0
END
WHERE em.payfreq IN ('H', 'Q', 'B', 'A');

-- Add previous roundup (PU00)
-- Step 1: Add previous roundup to tmp_calc as PU00
INSERT INTO tmp_calc (empl_id, his_type, calc_amt, new_totpaid, new_totpayable, new_nmth, new_loan)
SELECT 
    pc.empl_id, 
    'PU00', 
    pc.roundup,  -- The roundup amount from previous month
    0, 0, 0, 0
FROM tmp_prev_cum pc
WHERE pc.roundup <> 0
ON DUPLICATE KEY UPDATE 
    calc_amt = VALUES(calc_amt);

-- Step 2: Ensure PU00 records exist in py_masterpayded
-- This creates the permanent PU00 record
INSERT INTO py_masterpayded (
    his_empno, his_type,
    amtthismth, totamtpayable, totpaidtodate, his_balance,
    initialloan, hisvar, payindic, nmth,
    month1, month2, month3, month4, month5, month6,
    month7, month8, month9, month10, month11, month12,
    createdby, datecreated
)
SELECT 
    pc.empl_id,
    'PU00',
    0,  -- Will be updated from tmp_calc
    0, 0, 0,
    0, 0, '', 0,
    0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0,
    p_user, NOW()
FROM tmp_prev_cum pc
WHERE pc.roundup <> 0
  AND NOT EXISTS (
      SELECT 1 FROM py_masterpayded mp 
      WHERE mp.his_empno = pc.empl_id AND mp.his_type = 'PU00'
  );
  
UPDATE tmp_calc tc
INNER JOIN tmp_elements te 
    ON te.empl_id COLLATE utf8mb4_unicode_ci = tc.empl_id COLLATE utf8mb4_unicode_ci
    AND te.his_type COLLATE utf8mb4_unicode_ci = tc.his_type COLLATE utf8mb4_unicode_ci
SET tc.new_totpaid = CAST(te.totpaidtodate AS DECIMAL(20,4)) + CAST(tc.calc_amt AS DECIMAL(20,4));

-- Round amounts
UPDATE tmp_calc
SET calc_amt = ROUND(calc_amt, 2),
    new_totpaid = ROUND(new_totpaid, 2),
    new_totpayable = ROUND(new_totpayable, 2);


-- ====================================
-- 3D) UPDATE MASTER TABLES
-- ====================================
UPDATE py_masterpayded mp
INNER JOIN tmp_calc tc ON tc.empl_id = mp.his_empno AND tc.his_type = mp.his_type
SET mp.amtthismth = tc.calc_amt,
    mp.hisvar = 0,
    mp.totpaidtodate = tc.new_totpaid,
    mp.totamtpayable = CASE 
        -- Preserve marker values (0.001, 0.01, etc.)
        WHEN mp.totamtpayable > 0 AND mp.totamtpayable <= 0.1 
        THEN mp.totamtpayable  -- Keep existing 0.001
        ELSE tc.new_totpayable  -- Use calculated value
    END,
    mp.nmth = tc.new_nmth,
    mp.initialloan = tc.new_loan;

-- ====================================
-- 3E) CALCULATE TOTALS & TAX
-- ====================================
TRUNCATE TABLE tmp_totals;

INSERT INTO tmp_totals
SELECT 
tc.empl_id,
SUM(CASE WHEN LEFT(tc.his_type, 2) IN ('BP', 'BT') THEN tc.calc_amt ELSE 0 END),
SUM(CASE WHEN LEFT(tc.his_type, 2) = 'FP' THEN tc.new_totpaid ELSE 0 END),
SUM(CASE WHEN LEFT(tc.his_type, 2) = 'PR' THEN tc.calc_amt ELSE 0 END),
SUM(CASE WHEN LEFT(tc.his_type, 2) = 'PT' THEN tc.calc_amt ELSE 0 END),
SUM(CASE WHEN LEFT(tc.his_type, 2) = 'PL' THEN tc.calc_amt ELSE 0 END)
FROM tmp_calc tc
GROUP BY tc.empl_id;

-- Add previous roundup to notaxble
UPDATE tmp_totals tt
INNER JOIN tmp_prev_cum pc ON pc.empl_id = tt.empl_id
SET tt.notaxble = tt.notaxble + pc.roundup;

-- Calculate tax
TRUNCATE TABLE tmp_tax;

INSERT INTO tmp_tax
SELECT 
    tt.empl_id,
    COALESCE(pc.grosstodate, 0) + tt.paymth,  -- Always calculate gross
    
    -- taxfreepay: NULL for Navy/non-taxed
    CASE 
        WHEN be.taxed = 'No' THEN NULL
        WHEN p_globalcoy = 'NAVY' THEN NULL
        ELSE GREATEST(
            tt.frepay + (v_cumval * (COALESCE(pc.grosstodate, 0) + tt.paymth) / 100),
            v_mincard * v_month / 12
        )
    END,
    
    -- taxable: NULL for Navy/non-taxed
    CASE 
        WHEN be.taxed = 'No' THEN NULL
        WHEN p_globalcoy = 'NAVY' THEN NULL
        ELSE 0  -- Will calculate next
    END,
    
    0, 0  -- taxtodate, taxmth
FROM tmp_totals tt
LEFT JOIN tmp_prev_cum pc ON pc.empl_id = tt.empl_id
INNER JOIN tmp_batch_employees be ON be.empl_id = tt.empl_id;

-- Calculate taxable (only for taxed employees, not Navy)
UPDATE tmp_tax tx
INNER JOIN tmp_batch_employees be ON be.empl_id = tx.empl_id
SET tx.taxable = GREATEST(0, tx.grosstodate - COALESCE(tx.taxfreepay, 0))
WHERE be.taxed <> 'No' 
  AND p_globalcoy <> 'NAVY';

-- Calculate tax based on company
IF p_globalcoy = 'NAVY' THEN
    -- Navy: no tax calculation needed (already NULL)
    UPDATE tmp_tax SET taxtodate = 0, taxmth = 0;
    
ELSEIF p_gtaxed = 'No' THEN
    -- Company not taxed - skip all tax calculations
    UPDATE tmp_tax SET taxtodate = 0, taxmth = 0;
    
ELSEIF p_gtaxed = 'Yes' THEN
    -- Use previous tax
    UPDATE tmp_tax tx
    LEFT JOIN tmp_prev_cum pc ON pc.empl_id = tx.empl_id
    SET tx.taxtodate = COALESCE(pc.taxtodate, 0), 
        tx.taxmth = 0;
        
ELSE
-- Progressive tax calculation (matches SQL Server py_calculate_tax)
UPDATE tmp_tax tx
SET tx.taxtodate = (
SELECT COALESCE(SUM(
CASE
-- For each tax bracket, calculate tax on portion in that bracket
WHEN tx.taxable > t.lowbound THEN
LEAST(
tx.taxable - t.lowbound,
CASE 
WHEN t.highbound IS NULL THEN tx.taxable 
ELSE t.highbound - t.lowbound 
END
) * t.val / 100
ELSE 0
END
), 0)
FROM py_tax t
WHERE t.inter <> 999
);

-- Calculate minimum tax (perc from inter=999)
UPDATE tmp_tax tx
SET tx.taxtodate = GREATEST(
tx.taxtodate,
tx.grosstodate * (SELECT COALESCE(perc, 0) FROM py_tax WHERE inter = 999 LIMIT 1) / 100
);

-- Calculate tax for this month
UPDATE tmp_tax tx
LEFT JOIN tmp_prev_cum pc ON pc.empl_id = tx.empl_id
SET tx.taxmth = tx.taxtodate - COALESCE(pc.taxtodate, 0);
END IF;

-- Calculate net pay
TRUNCATE TABLE tmp_net;

INSERT INTO tmp_net
SELECT 
tt.empl_id,
ROUND(tt.paymth - tx.taxmth - tt.dedble + tt.notaxble - tt.loanpaid, 2),
0, 0
FROM tmp_totals tt
INNER JOIN tmp_tax tx ON tx.empl_id = tt.empl_id;

-- CRITICAL FIX: Calculate net difference
UPDATE tmp_net tn
INNER JOIN tmp_prev_cum pc ON pc.empl_id = tn.empl_id
SET tn.netdiff = CASE 
WHEN pc.netmth > 0 THEN 
FLOOR(100 * (tn.netpay - pc.netmth) / pc.netmth)
ELSE 0
END
WHERE pc.netmth > 0;

-- Set roundup if exceeds threshold
UPDATE tmp_net
SET roundup = CASE WHEN netdiff > v_perdiff THEN netdiff ELSE 0 END;

-- ====================================
-- 3F) UPDATE CUMULATIVE TABLE
-- ====================================
INSERT INTO py_mastercum (
his_empno, his_type, 
his_over, his_taxtodate, his_taxmth, his_taxabletodate, his_taxfreepaytodate,
his_grosstodate, his_grossmth, his_nettodate, his_netmth, his_lastpay,
createdby, datecreated
)
SELECT 
tt.empl_id, v_month,
tn.roundup, tx.taxtodate, tx.taxmth, tx.taxable, tx.taxfreepay,
tx.grosstodate, tt.paymth,
COALESCE(pc.nettodate, 0) + tn.netpay, tn.netpay, v_month,
p_user, NOW()
FROM tmp_totals tt
INNER JOIN tmp_tax tx ON tx.empl_id = tt.empl_id
INNER JOIN tmp_net tn ON tn.empl_id = tt.empl_id
LEFT JOIN tmp_prev_cum pc ON pc.empl_id = tt.empl_id
ON DUPLICATE KEY UPDATE
his_over = VALUES(his_over),
his_taxtodate = VALUES(his_taxtodate),
his_taxmth = VALUES(his_taxmth),
his_taxabletodate = VALUES(his_taxabletodate),
his_taxfreepaytodate = VALUES(his_taxfreepaytodate),
his_grosstodate = VALUES(his_grosstodate),
his_grossmth = VALUES(his_grossmth),
his_nettodate = VALUES(his_nettodate),
his_netmth = VALUES(his_netmth),
his_lastpay = VALUES(his_lastpay),
datecreated = NOW();

-- ====================================
-- 3G) CLEANUP & CONTINUE
-- ====================================
SET v_processed = v_processed + v_batch_count;
SET v_offset = v_offset + p_batch_size;

-- Commit every 10 batches
IF MOD(v_processed, (p_batch_size * 10)) = 0 THEN
COMMIT;
START TRANSACTION;
END IF;

END WHILE batch_loop;

-- Drop temp tables
DROP TEMPORARY TABLE IF EXISTS tmp_batch_employees;
DROP TEMPORARY TABLE IF EXISTS tmp_elements;
DROP TEMPORARY TABLE IF EXISTS tmp_element_meta;
DROP TEMPORARY TABLE IF EXISTS tmp_prev_cum;
DROP TEMPORARY TABLE IF EXISTS tmp_calc;
DROP TEMPORARY TABLE IF EXISTS tmp_totals;
DROP TEMPORARY TABLE IF EXISTS tmp_tax;
DROP TEMPORARY TABLE IF EXISTS tmp_net;


-- =====================================
-- 4) UPDATE PAYMENT FREQUENCY
-- =====================================
UPDATE py_elementType et
SET et.pmonth = CASE
WHEN et.payfreq = 'H' AND et.pmonth = v_month THEN 
CASE WHEN v_month + 6 > 12 THEN v_month + 6 - 12 ELSE v_month + 6 END
WHEN et.payfreq = 'Q' AND et.pmonth = v_month THEN 
CASE WHEN v_month + 3 > 12 THEN v_month + 3 - 12 ELSE v_month + 3 END
WHEN et.payfreq = 'B' AND et.pmonth = v_month THEN 
CASE WHEN v_month + 2 > 12 THEN v_month + 2 - 12 ELSE v_month + 2 END
WHEN et.payfreq = 'A' AND et.pmonth = v_month THEN
CASE WHEN v_month + 12 > 12 THEN v_month ELSE v_month END
ELSE et.pmonth
END
WHERE et.payfreq IN ('H', 'Q', 'B', 'A') AND et.pmonth = v_month;

-- =====================================
-- 5) FINALIZE
-- =====================================
INSERT INTO py_process_control (process_year, process_month, status, phase, started_by, started_date)
VALUES (v_year, v_month, 'CALCULATED', 'CALCULATION', p_user, NOW())
ON DUPLICATE KEY UPDATE 
status='CALCULATED', 
phase='CALCULATION', 
started_by=p_user, 
started_date=NOW(),
error_message=NULL;

SET v_exec_time = TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000;

INSERT INTO py_performance_log (
procedure_name, process_year, process_month, 
records_processed, execution_time_ms, 
started_at, completed_at, status
)
VALUES (
'sp_calculate_01_complete_optimized', 
v_year, v_month, v_processed,
v_exec_time, v_start, NOW(), 'SUCCESS'
);

COMMIT;

-- =====================================
-- 6) RETURN SUMMARY
-- =====================================
SELECT 
'SUCCESS' AS status,
v_processed AS employees_processed,
v_year AS process_year,
v_month AS process_month,
TIMESTAMPDIFF(SECOND, v_start, NOW()) AS time_seconds,
ROUND(v_processed / GREATEST(TIMESTAMPDIFF(SECOND, v_start, NOW()), 1), 2) AS employees_per_second;

END proc_end ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `sp_calculate_02_optimized` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `sp_calculate_02_optimized`(
    IN p_coycode VARCHAR(10)
)
BEGIN
    DECLARE v_curmth SMALLINT;
    DECLARE v_curyear INT;
    
    -- Error handling
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;
    
    START TRANSACTION;
    
    -- Clear temporary tables
    DELETE FROM py_tabcont;
    DELETE FROM py_tempsumm;
    
    -- Get current month and year (with error check)
    SELECT mth, ord INTO v_curmth, v_curyear
    FROM py_stdrate 
    WHERE type = 'BT05'
    LIMIT 1;
    
    -- Optimize: Process all pay/deductions in a single set-based operation
    -- This replaces the nested cursor loops for pay/deductions
    INSERT INTO py_tempsumm (pmonth, cyear, coyname, ledger1, net, tax, 
                            amt1, amt2, roundup, locdesc, fact, loc, 
                            desc1, type1, factory, work_station)
    SELECT 
        v_curmth,
        v_curyear,
        p_coycode,
        'LL',
        0,
        0,
        SUM(CASE 
            WHEN LEFT(mpd.his_type, 2) IN ('PR', 'PL') THEN 0 
            ELSE ROUND(mpd.amtthismth, 2)
        END) AS amt1,
        SUM(CASE 
            WHEN LEFT(mpd.his_type, 2) IN ('PR', 'PL') THEN ROUND(mpd.amtthismth, 2)
            ELSE 0 
        END) AS amt2,
        0,
        'DD',
        IFNULL(we.factory, '00') AS fact,
        IFNULL(we.location, '00') AS loc,
        '--',
        mpd.his_type AS type1,
        'FF',
        '' AS work_station
    FROM py_masterpayded mpd
    INNER JOIN py_wkemployees we ON mpd.his_empno = we.empl_id
    WHERE mpd.amtthismth > 0
    GROUP BY 
        IFNULL(we.factory, '00'),
        IFNULL(we.location, '00'),
        mpd.his_type
    ON DUPLICATE KEY UPDATE
        amt1 = amt1 + VALUES(amt1),
        amt2 = amt2 + VALUES(amt2);
    
    -- Optimize: Process NET (PY01) in a single set-based operation
    INSERT INTO py_tempsumm (pmonth, cyear, coyname, ledger1, net, tax, 
                            amt1, amt2, roundup, locdesc, fact, loc, 
                            desc1, type1, factory, work_station)
    SELECT 
        v_curmth,
        v_curyear,
        p_coycode,
        'LL',
        SUM(ROUND(IFNULL(mc.his_netmth, 0), 2)) AS net,
        0,
        0,
        0,
        0,
        'DD',
        IFNULL(we.factory, '00') AS fact,
        IFNULL(we.location, '00') AS loc,
        '--',
        'PY01' AS type1,
        'FF',
        '' AS work_station
    FROM py_mastercum mc
    INNER JOIN py_wkemployees we ON mc.his_empno = we.empl_id
    WHERE mc.his_type = v_curmth
    GROUP BY 
        IFNULL(we.factory, '00'),
        IFNULL(we.location, '00')
    ON DUPLICATE KEY UPDATE
        net = net + VALUES(net);
    
    -- Optimize: Process TAX (PY02) in a single set-based operation
    INSERT INTO py_tempsumm (pmonth, cyear, coyname, ledger1, net, tax, 
                            amt1, amt2, roundup, locdesc, fact, loc, 
                            desc1, type1, factory, work_station)
    SELECT 
        v_curmth,
        v_curyear,
        p_coycode,
        'LL',
        0,
        SUM(IFNULL(mc.his_taxmth, 0)) AS tax,
        0,
        0,
        0,
        'DD',
        IFNULL(we.factory, '00') AS fact,
        IFNULL(we.location, '00') AS loc,
        '--',
        'PY02' AS type1,
        'FF',
        '' AS work_station
    FROM py_mastercum mc
    INNER JOIN py_wkemployees we ON mc.his_empno = we.empl_id
    WHERE mc.his_type = v_curmth
    GROUP BY 
        IFNULL(we.factory, '00'),
        IFNULL(we.location, '00')
    ON DUPLICATE KEY UPDATE
        tax = tax + VALUES(tax);
    
    -- Optimize: Process ROUND UP (PY03) in a single set-based operation
    INSERT INTO py_tempsumm (pmonth, cyear, coyname, ledger1, net, tax, 
                            amt1, amt2, roundup, locdesc, fact, loc, 
                            desc1, type1, factory, work_station)
    SELECT 
        v_curmth,
        v_curyear,
        p_coycode,
        'LL',
        0,
        0,
        0,
        0,
        SUM(IFNULL(mc.his_roundup, 0)) AS roundup,
        'DD',
        IFNULL(we.factory, '00') AS fact,
        IFNULL(we.location, '00') AS loc,
        '--',
        'PY03' AS type1,
        'FF',
        '' AS work_station
    FROM py_mastercum mc
    INNER JOIN py_wkemployees we ON mc.his_empno = we.empl_id
    WHERE mc.his_type = v_curmth
    GROUP BY 
        IFNULL(we.factory, '00'),
        IFNULL(we.location, '00')
    ON DUPLICATE KEY UPDATE
        roundup = roundup + VALUES(roundup);
    
    COMMIT;
    
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `sp_extractrec_optimized` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `sp_extractrec_optimized`(IN `p_globalcoy` VARCHAR(10) CHARSET utf8mb4, IN `p_windicator` VARCHAR(3) CHARSET utf8mb4, IN `p_wcheck` VARCHAR(3) CHARSET utf8mb4, IN `p_user` VARCHAR(100) CHARSET utf8mb4)
BEGIN
    DECLARE v_start DATETIME DEFAULT NOW();
    DECLARE v_year INT;
    DECLARE v_month INT;
    DECLARE v_cutoff DATE;
    DECLARE v_count INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        INSERT INTO py_performance_log (
            procedure_name, process_year, process_month, status,
            started_at, completed_at, error_details
        ) VALUES (
            'sp_extractrec_optimized', COALESCE(v_year,0), COALESCE(v_month,0), 'FAILED',
            v_start, NOW(), CONCAT('Exception by ', COALESCE(p_user,''))
        );
        UPDATE py_process_control
        SET status='UPDATE_ERROR', error_message='Extract failed'
        WHERE process_year=v_year AND process_month=v_month;
        RESIGNAL;
    END;

    START TRANSACTION;

    -- Step 1: Determine current payroll period (BT05)
    SELECT COALESCE(ord, YEAR(CURDATE())), COALESCE(mth, MONTH(CURDATE()))
    INTO v_year, v_month
    FROM py_stdrate
    WHERE type COLLATE utf8mb4_unicode_ci = 'BT05' COLLATE utf8mb4_unicode_ci
    LIMIT 1;

    IF v_year IS NULL OR v_month IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BT05 not configured in py_stdrate';
    END IF;

    -- Cutoff = first day of the current processing month.
    SET v_cutoff = STR_TO_DATE(CONCAT(v_year, LPAD(v_month, 2, '0'), '01'), '%Y%m%d');

    -- NAVY rule: anyone who left on ANY day of the current month must NOT be
    -- extracted. Push the cutoff forward to the first day of NEXT month so that
    -- a DateLeft anywhere inside this month fails the `DateLeft >= v_cutoff`
    -- test below and is excluded. DATE_ADD handles the December -> next-January
    -- (and year) rollover automatically, so no manual month/year arithmetic.
    -- Non-NAVY companies keep the original cutoff (first of this month), i.e.
    -- someone who leaves mid-month is still included for them.
    IF p_globalcoy COLLATE utf8mb4_unicode_ci = 'NAVY' COLLATE utf8mb4_unicode_ci THEN
        SET v_cutoff = DATE_ADD(v_cutoff, INTERVAL 1 MONTH);
    END IF;

    -- Step 2: Clear working employee table
    TRUNCATE TABLE py_wkemployees;

    -- Step 3: Extract eligible employees
    INSERT INTO py_wkemployees (
        Empl_ID, Surname, OtherName, Title, TITLEDESC, Sex, JobClass, Jobtitle, MaritalStatus,
        Factory, Location, Birthdate, DateEmpl, DateLeft,
        TELEPHONE, HOMEADDR, nok_name, Bankcode, bankbranch, BankACNumber, InternalACNo,
        StateofOrigin, LocalGovt, TaxCode, NSITFcode, NHFcode, seniorno, command, nok_addr,
        Language1, Fluency1, Language2, Fluency2, Language3, Fluency3, Country, Height, Weight,
        BloodGroup, Genotype, entry_mode, Status, datepmted, dateconfirmed, taxed, gradelevel,
        gradetype, entitlement, town, createdby, datecreated, nok_relation, specialisation,
        accomm_type, qual_allow, sp_qual_allow, rent_subsidy, instruction_allow, command_allow,
        award, payrollclass, taxstate, gsm_number
    )
    SELECT
        e.Empl_ID, e.Surname, e.OtherName, e.Title, e.TITLEDESC, e.Sex, e.JobClass, e.Jobtitle, e.MaritalStatus,
        e.Factory, e.Location, e.Birthdate, e.DateEmpl, e.DateLeft,
        e.TELEPHONE, e.HOMEADDR, e.nok_name, e.Bankcode, e.bankbranch, e.BankACNumber, e.InternalACNo,
        e.StateofOrigin, e.LocalGovt, e.TaxCode, e.NSITFcode, e.NHFcode, e.seniorno, e.command, e.nok_addr,
        e.Language1, e.Fluency1, e.Language2, e.Fluency2, e.Language3, e.Fluency3, e.Country, e.Height, e.Weight,
        e.BloodGroup, e.Genotype, e.entry_mode, e.Status, e.datepmted, e.dateconfirmed, e.taxed, e.gradelevel,
        e.gradetype, e.entitlement, e.town, p_user, NOW(), e.nok_relation, e.specialisation,
        e.accomm_type, e.qual_allow, e.sp_qual_allow, e.rent_subsidy, e.instruction_allow, e.command_allow,
        e.award, e.payrollclass, e.state, e.gsm_number
    FROM hicaddata.hr_employees e
    WHERE e.payrollclass COLLATE utf8mb4_unicode_ci = p_windicator COLLATE utf8mb4_unicode_ci
      AND (
            e.DateLeft IS NULL
         OR e.DateLeft COLLATE utf8mb4_unicode_ci = ''
         OR (
                CASE
                    WHEN e.DateLeft LIKE '%-%' THEN STR_TO_DATE(e.DateLeft, '%Y-%m-%d')
                    WHEN LENGTH(e.DateLeft) = 8 THEN STR_TO_DATE(e.DateLeft, '%Y%m%d')
                    ELSE '2099-12-31'
                END
                >= v_cutoff
             )
          )
      AND (
          p_globalcoy COLLATE utf8mb4_unicode_ci <> 'NAVY' COLLATE utf8mb4_unicode_ci
          OR (e.emolumentform COLLATE utf8mb4_unicode_ci = 'Yes' COLLATE utf8mb4_unicode_ci)
      );

    SET v_count = ROW_COUNT();

    -- Step 4: Update control and log
    INSERT INTO py_process_control (
        process_year, process_month, status, phase, started_by, started_date
    ) VALUES (
        v_year, v_month, 'EXTRACTED', 'EXTRACTION', p_user, NOW()
    )
    ON DUPLICATE KEY UPDATE
        status='EXTRACTED', phase='EXTRACTION', started_by=p_user, started_date=NOW();

    INSERT INTO py_performance_log (
        procedure_name, process_year, process_month, records_processed,
        execution_time_ms, started_at, completed_at, status
    )
    VALUES (
        'sp_extractrec_optimized',
        v_year, v_month, v_count,
        TIMESTAMPDIFF(MICROSECOND, v_start, NOW())/1000,
        v_start, NOW(), 'SUCCESS'
    );

    COMMIT;

    SELECT 'SUCCESS' AS status, v_year AS process_year, v_month AS process_month, v_count AS records_extracted;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 DROP PROCEDURE IF EXISTS `sp_send_pay_sms_optimized` */;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci ;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'STRICT_TRANS_TABLES,STRICT_ALL_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,TRADITIONAL,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `sp_send_pay_sms_optimized`(
    IN p_year INT,
    IN p_month TINYINT,
    IN p_payrollclass VARCHAR(2)
)
BEGIN
    DECLARE v_start_time DATETIME DEFAULT NOW();
    DECLARE v_count INT DEFAULT 0;
    DECLARE v_mthdesc VARCHAR(20);
    
    SELECT mthdesc INTO v_mthdesc FROM ac_months WHERE cmonth = p_month LIMIT 1;
    
    START TRANSACTION;
    
    INSERT INTO fl_pendingSMS (telephone, message, isSent, retrycount, created_date)
    SELECT 
        e.telephone,
        CONCAT('PAYROLL ALERT: Your ', v_mthdesc, ' ', p_year, 
               ' salary of NGN ', FORMAT(mc.his_netmth, 2), 
               ' has been processed. Check your account. - NAVY'),
        NULL, 0, NOW()
    FROM py_mastercum mc
    INNER JOIN hr_employees e ON e.empl_id = mc.his_empno
    WHERE mc.his_type = p_month
    AND e.payrollclass = p_payrollclass
    AND IFNULL(e.telephone, '') != ''
    AND mc.his_netmth > 0
    AND NOT EXISTS (
        SELECT 1 FROM fl_pendingSMS 
        WHERE telephone = e.telephone 
        AND message LIKE CONCAT('%', v_mthdesc, ' ', p_year, '%')
    );
    
    SET v_count = ROW_COUNT();
    
    COMMIT;
    
    INSERT INTO py_performance_log (procedure_name, records_processed, execution_time_ms, 
                                     started_at, completed_at, status)
    VALUES ('sp_send_pay_sms_optimized', v_count,
            TIMESTAMPDIFF(MICROSECOND, v_start_time, NOW())/1000, v_start_time, NOW(), 'SUCCESS');
    
    SELECT 'SUCCESS' as status, v_count as sms_queued, 'SMS notifications queued for sending' as message;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ;
/*!50003 DROP PROCEDURE IF EXISTS `test_insert_debug` */;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci ;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_0900_ai_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE PROCEDURE `test_insert_debug`(
    IN p_user VARCHAR(50),
    IN p_batch_size INT,
    IN p_globalcoy VARCHAR(10),
    IN p_gtaxed VARCHAR(3)
)
BEGIN
    DECLARE v_year INT;
    DECLARE v_month TINYINT;
    DECLARE v_prev_month TINYINT;
    
    -- Log start
    INSERT INTO py_debug_log (log_time, log_message, p_user_value)
    VALUES (NOW(), 'Test procedure started', p_user);
    
    -- Get values
    SELECT COALESCE(ord, YEAR(CURDATE())), COALESCE(mth, MONTH(CURDATE())), COALESCE(pmth, MONTH(CURDATE())-1)
    INTO v_year, v_month, v_prev_month
    FROM py_stdrate WHERE type='BT05' LIMIT 1;
    
    -- Log after SELECT
    INSERT INTO py_debug_log (log_time, log_message, v_year_value, v_month_value)
    VALUES (NOW(), 'After SELECT', v_year, v_month);
    
    -- Try the INSERT
    INSERT INTO py_process_control 
    (process_year, process_month, status, phase, started_by, started_date) 
    VALUES 
    (v_year, v_month, 'CALCULATED', 'CALCULATION', p_user, NOW()) 
    ON DUPLICATE KEY UPDATE 
        status = 'CALCULATED', 
        phase = 'CALCULATION', 
        started_by = p_user, 
        started_date = NOW(), 
        error_message = NULL;
    
    -- Log success
    INSERT INTO py_debug_log (log_time, log_message)
    VALUES (NOW(), 'INSERT successful');
    
    SELECT 'SUCCESS' AS result;
END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
ALTER DATABASE `hicaddata` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-29  8:46:42
